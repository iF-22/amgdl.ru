using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;

static void Check(bool value,string label)
{
    if (!value) throw new Exception(label);
    Console.WriteLine("OK "+label);
}

const string plan = """
    {
      "goals":[
        {"id":"a","title":"Чтение","mode":"sum","due":"2027-01-03"},
        {"id":"b","title":"Бег","unit":"км","firstCheck":"2027-01-03","frequency":"week","due":"2027-05-01"},
        {"id":"c","title":"Язык","unit":"мин","firstCheck":"2027-01-31","frequency":"month","due":"2027-05-15"},
        {"id":"d","title":"По событию","frequency":"event","due":"2027-01-03"}
      ],
      "tasks":[
        {"goal":"a","title":"Читать","start":"2027-01-01","time":"08:00","days":[6],"effort":{"amount":20,"unit":"страниц"},"entries":{"2027-01-03":[6,10]}},
        {"goal":"b","title":"Пробежка","start":"2027-01-03","time":"08:00","days":[]},
        {"goal":"b","title":"Пить воду","start":"2027-01-03","time":"08:05","days":[]},
        {"goal":"a","title":"Без времени","start":"2027-01-03","time":"","days":[]},
        {"goal":"a","title":"Выключено","start":"2027-01-03","time":"08:00","days":[],"remind":false},
        {"goal":"a","title":"Выполнено","start":"2027-01-03","time":"08:00","days":[],"done":["2027-01-03"]},
        {"goal":"a","title":"Готово","start":"2027-01-03","time":"08:00","days":[],"effort":{"unit":"км"},"entries":{"2027-01-03":[7,5]}},
        {"goal":"a","title":"Старая версия","start":"2027-01-01","until":"2027-01-02","time":"08:00","days":[6]},
        {"goal":"a","title":"Новая версия","start":"2027-01-04","time":"00:10","days":[0]}
      ],
      "reviews":{}
    }
    """;
var actions = new NotificationSettings(true);
var all = new NotificationSettings(true,15,"19:00","18:00");
NotificationSchedule Schedule(NotificationSettings? settings=null,DeviceSettings? device=null,string json=plan,
    HashSet<string>? history=null,string zone="UTC") => new(json,settings??actions,device??new(),TimeZoneInfo.FindSystemTimeZoneById(zone),history??[]);
var at = DateTimeOffset.Parse("2027-01-03T07:45Z");
var schedule = Schedule();
var first = schedule.Upcoming(at).Single().Message;
Check(!Schedule(new()).Upcoming(at,true).Any(),"all categories off by default");
Check(first.Summary=="2 действия" && first.Body=="Читать · осталось 4 из 10 страниц\nПробежка","group across goals, partial amount, exclusions and one-off");
Check(schedule.Upcoming(at.AddMinutes(5)).Single().Message.Body=="Пить воду","nearby times stay separate");
Check(schedule.Upcoming(at.AddMinutes(1),true).Single().When==at.AddMinutes(5),"preview uses next slot");
Check(schedule.Upcoming(at.AddMinutes(15)).Single().Message.Tag==first.Tag,"late addition at start");
Check(!Schedule(history:[first.Tag]).Upcoming(at.AddMinutes(15)).Any(),"no repeat at start");
Check(!Schedule(actions with {Minutes=0}).Upcoming(at).Any(),"at start only");
Check(Schedule(actions with {Minutes=30}).Upcoming(at.AddMinutes(-15)).Any(),"custom interval");
Check(Schedule(device:new(false)).Upcoming(at).Single().Message.Body=="2 действия","private content");
Check(!Schedule(device:new(true,"07:00","07:46")).Upcoming(at).Any(),"daytime quiet hours");
var late = DateTimeOffset.Parse("2027-01-03T23:55Z");
Check(schedule.Upcoming(late).Single().Message.Day=="2027-01-04","next day before midnight");
Check(!Schedule(device:new(true,"23:00","07:00")).Upcoming(late).Any(),"overnight quiet hours");
Check(!Schedule(device:new(true,"23:00","00:00")).Upcoming(late.AddMinutes(15)).Any(),"quiet reminders not deferred");
Check(Schedule(zone:"Europe/Moscow").Upcoming(at.AddHours(-3)).Any(),"browser time zone");
Check(Schedule(all).Upcoming(late.AddMinutes(-295)).Single().Message.Kind=="weekly","weekly on Sunday");
Check(Schedule(all).Upcoming(late.AddMinutes(-355)).Single().Message.Body=="Бег","manual measurements only");
var reviewed = plan.Replace("\"reviews\":{}", """
    "reviews":{"2026-12-28":{"checks":{"a":{"decision":{}},"b":{"unit":"км","actual":0,"decision":{}}}}}
    """);
Check(!Schedule(all,json:reviewed).Upcoming(late.AddMinutes(-295)).Any(),"review completed");
Check(!Schedule(all,json:reviewed).Upcoming(late.AddMinutes(-355)).Any(),"zero measurement is recorded");
Check(Schedule(all).Upcoming(DateTimeOffset.Parse("2027-02-28T18:00Z")).Single().Message.Body.Contains("Язык"),"end of month");
Check(!new DeviceSettings(true,"12:00","12:00").Valid && !new NotificationSettings(true,8).Valid,"invalid settings");

var folder = Directory.CreateTempSubdirectory("notifications-");
try
{
    var config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string,string?> { ["DataDir"]=folder.FullName }).Build();
    var database = new Database(config);
    var context = new DefaultHttpContext();
    context.Request.Headers.Cookie=Database.Cookie+"=sample";
    using (var db=database.Open())
    using (var seed=db.Query("""
        ALTER TABLE sessions ADD COLUMN reminder TEXT;
        ALTER TABLE sessions ADD COLUMN sent TEXT;
        INSERT INTO users(id,recovery,plan) VALUES ('owner','test',$plan);
        INSERT INTO sessions(token,user_id,id,device,expires,can_enroll_until,endpoint,reminder,zone)
        VALUES ($token,'owner','one','phone',unixepoch()+3600,0,'old','09:00','UTC'),
        ($second,'owner','two','desktop',unixepoch()+3600,0,NULL,NULL,NULL);
        """,("$token",Database.Token(context)),("$second",Database.Hash("second")),("$plan",plan))) seed.ExecuteNonQuery();
    database = new Database(config);
    long Count(string sql)
    {
        using var db = database.Open();
        using var command = db.Query(sql);
        return (long)command.ExecuteScalar()!;
    }
    Check(Count("SELECT count(*) FROM sessions JOIN users ON user_id=users.id WHERE endpoint IS NULL AND plan IS NOT NULL")==2,"only legacy subscriptions cleared");

    var handler = new PushTransport();
    using var service = new Reminders(database,NullLogger<Reminders>.Instance,handler);
    using var key = ECDiffieHellman.Create(ECCurve.NamedCurves.nistP256);
    var point = key.ExportParameters(false).Q;
    var request = new Reminder("https://fcm.googleapis.com/fcm/send/test","UTC",actions,new(),
        WebEncoders.Base64UrlEncode([4,..point.X!,..point.Y!]),WebEncoders.Base64UrlEncode(RandomNumberGenerator.GetBytes(16)),0,"owner");
    int? Configure(Reminder input) => ((IStatusCodeHttpResult)service.Configure(context,input)).StatusCode;
    Check(Configure(request with {Auth="bad"})==400,"invalid subscription rejected");
    Check(Configure(request)==200 && Count("SELECT count(*) FROM notification_devices")==1,"device opt-in");
    Check(Configure(request)==409,"stale settings rejected");
    Check(Count("SELECT count(*) FROM sessions WHERE endpoint IS NULL")==1,"other device remains disabled");
    database = new Database(config);
    await service.Tick(at,default);
    await service.Tick(at,default);
    await service.Tick(at.AddMinutes(15),default);
    Check(handler.Requests==1 && handler.Encrypted && Count("SELECT count(*) FROM notification_history")==1,"encrypted send once after restart");
    Check(Configure(request with {Version=1})==200,"re-save");
    await service.Tick(at,default);
    Check(handler.Requests==1,"re-saving keeps history");
    Check(((IStatusCodeHttpResult)await service.Test(context)).StatusCode==200 && handler.Requests==2
        && Count("SELECT count(*) FROM notification_history")==1,"test push independent of scheduled history");
    var other = new DefaultHttpContext();
    other.Request.Headers.Cookie=Database.Cookie+"=second";
    var desktop = request with {Endpoint=request.Endpoint+"2",Version=2,Settings=new(true,30),Device=new(false,"07:00","09:00")};
    Check(((IStatusCodeHttpResult)service.Configure(other,desktop)).StatusCode==200,"enable second device");
    await service.Tick(at.AddMinutes(-10),default);
    Check(handler.Requests==3 && Count("SELECT count(*) FROM notification_history WHERE session_id='one'")==2
        && Count("SELECT count(*) FROM notification_history WHERE session_id='two'")==0,"shared lead time and separate quiet hours");
    Check(((IStatusCodeHttpResult)service.Configure(other,desktop with { Endpoint=null })).StatusCode==200
        && Count("SELECT count(*) FROM notification_devices")==1,"disable just one device");
    handler.Status=HttpStatusCode.Gone;
    await service.Tick(late.AddMinutes(-15),default);
    Check(handler.Requests==4 && Count("SELECT count(*) FROM notification_devices")==0,"expired subscription removed");
}
finally { folder.Delete(true); }

class PushTransport : HttpMessageHandler
{
    public int Requests;
    public bool Encrypted;
    public HttpStatusCode Status=HttpStatusCode.Created;
    protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request,CancellationToken stop)
    {
        Requests++;
        var bytes = await request.Content!.ReadAsByteArrayAsync(stop);
        Encrypted = request.Content.Headers.ContentEncoding.Contains("aes128gcm") && request.Headers.Authorization?.Scheme=="vapid"
            && bytes.Length>100 && !Encoding.UTF8.GetString(bytes).Contains("Пробежка");
        return new HttpResponseMessage(Status);
    }
}

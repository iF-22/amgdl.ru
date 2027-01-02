using System.Net;
using System.Security.Cryptography;
using System.Text.Encodings.Web;
using System.Text.Json;
using Lib.Net.Http.WebPush;
using Lib.Net.Http.WebPush.Authentication;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.Data.Sqlite;

record Reminder(string? Endpoint, string? Zone, NotificationSettings? Settings, DeviceSettings? Device,
    string? P256dh, string? Auth, long Version, string? Owner);
record ZoneUpdate(string Zone);
record Destination(string Id, string Endpoint, string P256dh, string Auth);

sealed class Reminders : BackgroundService
{
    readonly Database database;
    readonly ILogger<Reminders> log;
    readonly HttpClient client;
    readonly PushServiceClient push;
    readonly VapidAuthentication authentication;
    static readonly JsonSerializerOptions Payload = new(JsonSerializerDefaults.Web) { Encoder=JavaScriptEncoder.UnsafeRelaxedJsonEscaping };
    public string PublicKey { get; }

    public Reminders(Database database, ILogger<Reminders> log, HttpMessageHandler? handler = null)
    {
        this.database = database;
        this.log = log;
        using var key = ECDsa.Create(ECCurve.NamedCurves.nistP256);
        var path = Path.Combine(database.Folder, "vapid.key");
        if (File.Exists(path)) key.ImportPkcs8PrivateKey(File.ReadAllBytes(path),out _);
        else File.WriteAllBytes(path, key.ExportPkcs8PrivateKey());
        var parameters = key.ExportParameters(true);
        var point = parameters.Q;
        PublicKey = WebEncoders.Base64UrlEncode([4, ..point.X!, ..point.Y!]);
        authentication = new(PublicKey,WebEncoders.Base64UrlEncode(parameters.D!)) { Subject="https://amgdl.ru" };
        client = new(handler ?? new HttpClientHandler { AllowAutoRedirect = false }) { Timeout=TimeSpan.FromSeconds(10) };
        push = new(client) { DefaultAuthentication=authentication, DefaultAuthenticationScheme=VapidAuthenticationScheme.Vapid, AutoRetryAfter=false };
    }

    static bool Allowed(Uri uri) => uri.Scheme == "https" && uri.IsDefaultPort && uri.UserInfo == "" &&
        (uri.Host is "fcm.googleapis.com" or "updates.push.services.mozilla.com" or "web.push.apple.com"
         || uri.Host.EndsWith(".notify.windows.com",StringComparison.Ordinal)
         || uri.Host.EndsWith(".push.apple.com",StringComparison.Ordinal));

    static bool ValidKeys(Reminder input)
    {
        if (input.P256dh is not {Length:87} || input.Auth is not {Length:22}) return false;
        try
        {
            var point = WebEncoders.Base64UrlDecode(input.P256dh);
            if (point.Length!=65 || point[0]!=4 || WebEncoders.Base64UrlDecode(input.Auth).Length!=16) return false;
            using var key = ECDiffieHellman.Create(new ECParameters {
                Curve=ECCurve.NamedCurves.nistP256, Q=new ECPoint { X=point[1..33], Y=point[33..] }
            });
            return true;
        }
        catch (Exception e) when (e is FormatException or CryptographicException or ArgumentException) { return false; }
    }

    static bool ValidZone(string? zone) => zone is {Length: > 0 and <= 80} && TimeZoneInfo.TryFindSystemTimeZoneById(zone,out _);

    public IResult Configure(HttpContext context, Reminder input)
    {
        if (input.Endpoint != null &&
            (input.Endpoint.Length > 3000 || !Uri.TryCreate(input.Endpoint, UriKind.Absolute, out var uri)
            || !Allowed(uri) || !ValidKeys(input) || !ValidZone(input.Zone)
            || input.Settings is not {Valid:true} || input.Device is not {Valid:true}))
            return Results.BadRequest("Проверьте настройки и обновите подписку на этом устройстве.");

        using var db = database.Open();
        using var tx = db.BeginTransaction();
        using var find = tx.Query("SELECT id,user_id FROM sessions WHERE token=$t AND expires>unixepoch()",("$t",Database.Token(context)));
        using var row = find.ExecuteReader();
        if (!row.Read()) return Results.Unauthorized();
        var id = row.GetString(0);
        var owner = row.GetString(1);
        row.Close();
        if (owner!=input.Owner) return Results.Conflict("Аккаунт изменился. Обновите страницу.");
        try
        {
            using var session = tx.Query("""
                UPDATE sessions SET endpoint=$endpoint, zone=$zone WHERE id=$id
                """, ("$endpoint",input.Endpoint), ("$zone",input.Endpoint==null ? null : input.Zone), ("$id",id));
            session.ExecuteNonQuery();
            if (input.Endpoint==null)
            {
                RemoveDevice(tx,id);
            }
            else
            {
                using var settings = tx.Query("""
                    INSERT INTO notification_settings(user_id,settings,version) VALUES ($owner,$settings,1)
                    ON CONFLICT(user_id) DO UPDATE SET settings=$settings,version=version+1 WHERE version=$version
                    """, ("$owner",owner), ("$settings",JsonSerializer.Serialize(input.Settings)), ("$version",input.Version));
                if (settings.ExecuteNonQuery()!=1) return Results.Conflict("Настройки изменились. Закройте окно и обновите страницу.");
                using var device = tx.Query("""
                    INSERT INTO notification_devices(session_id,settings,p256dh,auth) VALUES ($id,$settings,$key,$auth)
                    ON CONFLICT(session_id) DO UPDATE SET settings=$settings,p256dh=$key,auth=$auth
                    """, ("$id",id), ("$settings",JsonSerializer.Serialize(input.Device)), ("$key",input.P256dh), ("$auth",input.Auth));
                device.ExecuteNonQuery();
            }
            tx.Commit();
            return Results.Ok();
        }
        catch (SqliteException e) when (e.SqliteErrorCode == 19)
        {
            return Results.Conflict("Обновите подписку на этом устройстве.");
        }
    }

    static void RemoveDevice(SqliteTransaction tx, string id)
    {
        using var remove = tx.Query("""
            DELETE FROM notification_devices WHERE session_id=$id;
            UPDATE notification_settings SET version=version+1 WHERE user_id=(SELECT user_id FROM sessions WHERE id=$id);
            """, ("$id",id));
        remove.ExecuteNonQuery();
    }

    public IResult UpdateZone(HttpContext context, ZoneUpdate input)
    {
        if (!ValidZone(input.Zone)) return Results.BadRequest("Проверьте часовой пояс.");
        using var db = database.Open();
        using var update = db.Query("""
            UPDATE sessions SET zone=$zone WHERE token=$token AND expires>unixepoch() AND endpoint IS NOT NULL
            """, ("$zone",input.Zone), ("$token",Database.Token(context)));
        update.ExecuteNonQuery();
        return Results.Ok();
    }

    static HashSet<string> History(SqliteConnection db, string id)
    {
        using var query = db.Query("SELECT tag FROM notification_history WHERE session_id=$id",("$id",id));
        using var row = query.ExecuteReader();
        var sent = new HashSet<string>();
        while (row.Read()) sent.Add(row.GetString(0));
        return sent;
    }

    public IResult Preview(HttpContext context, Reminder input)
    {
        if (!ValidZone(input.Zone) || input.Settings is not {Valid:true} || input.Device is not {Valid:true})
            return Results.BadRequest("Проверьте настройки напоминаний.");
        using var db = database.Open();
        using var query = db.Query("""
            SELECT s.id,plan FROM sessions s JOIN users u ON u.id=s.user_id
            WHERE token=$token AND expires>unixepoch() AND s.user_id=$owner
            """, ("$token",Database.Token(context)), ("$owner",input.Owner));
        using var row = query.ExecuteReader();
        if (!row.Read()) return Results.Unauthorized();
        var zone = TimeZoneInfo.FindSystemTimeZoneById(input.Zone!);
        var schedule = new NotificationSchedule(row.IsDBNull(1)?null:row.GetString(1),input.Settings,input.Device,zone,History(db,row.GetString(0)));
        var next = schedule.Upcoming(DateTimeOffset.UtcNow,true).FirstOrDefault();
        return Results.Ok(new { when=next?.When, summary=next?.Message.Summary });
    }

    public async Task<IResult> Test(HttpContext context)
    {
        Destination device;
        using (var db = database.Open())
        {
            using var query = db.Query("""
                SELECT s.id,endpoint,p256dh,auth FROM sessions s JOIN notification_devices d ON s.id=d.session_id
                WHERE token=$token AND endpoint IS NOT NULL AND expires>unixepoch()
                """, ("$token",Database.Token(context)));
            using var row = query.ExecuteReader();
            if (!row.Read()) return Results.BadRequest("Сначала включите уведомления на этом устройстве.");
            device = new(row.GetString(0),row.GetString(1),row.GetString(2),row.GetString(3));
        }
        var notice = new Notice("test","",null,"Амигдала","Пробное уведомление. Всё работает!","");
        return await Send(device,notice,60,context.RequestAborted) ? Results.Ok()
            : Results.Json("Не удалось отправить уведомление. Проверьте подписку.",statusCode:502);
    }

    async Task<bool> Send(Destination device, Notice notice, int ttl, CancellationToken stop)
    {
        HttpStatusCode status;
        try
        {
            var subscription = new PushSubscription { Endpoint=device.Endpoint };
            subscription.SetKey(PushEncryptionKeyName.P256DH,device.P256dh);
            subscription.SetKey(PushEncryptionKeyName.Auth,device.Auth);
            var message = new PushMessage(JsonSerializer.Serialize(notice,Payload)) {
                TimeToLive=ttl, Urgency=PushMessageUrgency.High
            };
            await push.RequestPushMessageDeliveryAsync(subscription,message,stop);
            return true;
        }
        catch (PushServiceClientException error) { status=error.StatusCode; }
        catch (Exception error) when (!stop.IsCancellationRequested)
        {
            log.LogWarning("Push service unavailable ({Error})",error.GetType().Name);
            return false;
        }
        if (status is HttpStatusCode.NotFound or HttpStatusCode.Gone)
        {
            using var db = database.Open();
            using var tx = db.BeginTransaction();
            using var update = tx.Query("""
                UPDATE sessions SET endpoint=NULL,zone=NULL WHERE id=$id AND endpoint=$url
                """, ("$id",device.Id), ("$url",device.Endpoint));
            if (update.ExecuteNonQuery()==1) RemoveDevice(tx,device.Id);
            tx.Commit();
        }
        else log.LogWarning("Push service returned {Status}",status);
        return false;
    }

    record Delivery(Destination Device, Notice Notice, long Revision, long Version, string Zone);

    List<Delivery> Due(DateTimeOffset now)
    {
        using var db = database.Open();
        using var clean = db.Query("DELETE FROM notification_history WHERE created < unixepoch()-7*86400");
        clean.ExecuteNonQuery();
        using var query = db.Query("""
            SELECT s.id,endpoint,zone,plan,n.settings,d.settings,p256dh,auth,revision,n.version
            FROM notification_devices d JOIN sessions s ON d.session_id=s.id
            JOIN users u ON s.user_id=u.id JOIN notification_settings n ON n.user_id=u.id
            WHERE endpoint IS NOT NULL AND expires>unixepoch() AND plan IS NOT NULL
            """);
        using var row = query.ExecuteReader();
        var due = new List<Delivery>();
        while (row.Read())
        {
            try
            {
                if (!TimeZoneInfo.TryFindSystemTimeZoneById(row.GetString(2),out var zone)) continue;
                var id = row.GetString(0);
                var schedule = new NotificationSchedule(row.GetString(3),
                    JsonSerializer.Deserialize<NotificationSettings>(row.GetString(4))!,
                    JsonSerializer.Deserialize<DeviceSettings>(row.GetString(5))!,zone,History(db,id));
                var device = new Destination(id,row.GetString(1),row.GetString(6),row.GetString(7));
                foreach (var item in schedule.Upcoming(now))
                    due.Add(new(device,item.Message,row.GetInt64(8),row.GetInt64(9),zone.Id));
            }
            catch (Exception e) { log.LogWarning("Invalid reminder schedule ({Error})",e.GetType().Name); }
        }
        return due;
    }

    async Task Deliver(Delivery item, DateTimeOffset now, CancellationToken stop)
    {
        var device = item.Device;
        using var db = database.Open();
        using var check = db.Query("""
            SELECT 1 FROM sessions s JOIN users u ON u.id=s.user_id
            JOIN notification_settings n ON n.user_id=u.id
            WHERE s.id=$id AND endpoint=$url AND expires>unixepoch() AND u.revision=$rev
            AND n.version=$version AND s.zone=$zone
            """, ("$id",device.Id), ("$url",device.Endpoint), ("$rev",item.Revision),
            ("$version",item.Version), ("$zone",item.Zone));
        if (check.ExecuteScalar()==null) return;
        // Never keep a message queued across quiet hours or for a long offline period.
        var ttl = 60 - now.Second;
        if (!await Send(device,item.Notice,ttl,stop)) return;
        using var save = db.Query(
            "INSERT OR IGNORE INTO notification_history(session_id,tag) SELECT id,$tag FROM sessions WHERE id=$id",
            ("$id",device.Id), ("$tag",item.Notice.Tag));
        save.ExecuteNonQuery();
    }

    internal async Task Tick(DateTimeOffset now,CancellationToken stop)
    {
        await Parallel.ForEachAsync(Due(now),new ParallelOptions { MaxDegreeOfParallelism=8,CancellationToken=stop },
            async (item,token)=>await Deliver(item,now,token));
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            try { await Tick(DateTimeOffset.UtcNow,stoppingToken); }
            catch (Exception ex) when (!stoppingToken.IsCancellationRequested)
            {
                log.LogError("Reminder check failed ({Error})",ex.GetType().Name);
            }
            var now = DateTimeOffset.UtcNow;
            await Task.Delay(TimeSpan.FromMinutes(1)-TimeSpan.FromTicks(now.Ticks%TimeSpan.TicksPerMinute),stoppingToken);
        }
    }

    public override void Dispose()
    {
        authentication.Dispose();
        client.Dispose();
        base.Dispose();
    }
}

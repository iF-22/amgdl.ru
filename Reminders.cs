using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.WebUtilities;

record Reminder(string? Endpoint, string? Time, string? Zone);

sealed class Reminders : BackgroundService
{
    readonly Database database;
    readonly ILogger<Reminders> log;
    readonly HttpClient client = new(new HttpClientHandler { AllowAutoRedirect = false }) { Timeout = TimeSpan.FromSeconds(10) };
    readonly ECDsa key = ECDsa.Create(ECCurve.NamedCurves.nistP256);
    public string PublicKey { get; }

    public Reminders(Database database, ILogger<Reminders> log)
    {
        this.database = database;
        this.log = log;
        var path = Path.Combine(database.Folder, "vapid.key");
        if (File.Exists(path)) key.ImportPkcs8PrivateKey(File.ReadAllBytes(path),out _);
        else File.WriteAllBytes(path, key.ExportPkcs8PrivateKey());
        var point = key.ExportParameters(false).Q;
        PublicKey = WebEncoders.Base64UrlEncode([4, ..point.X!, ..point.Y!]);
    }

    static bool Allowed(Uri uri) => uri.Scheme == "https" && uri.IsDefaultPort && uri.UserInfo == "" &&
        (uri.Host is "fcm.googleapis.com" or "updates.push.services.mozilla.com" or "web.push.apple.com"
         || uri.Host.EndsWith(".notify.windows.com",StringComparison.Ordinal)
         || uri.Host.EndsWith(".push.apple.com",StringComparison.Ordinal));

    public IResult Configure(HttpContext context, Reminder input)
    {
        if (input.Endpoint != null &&
            (input.Endpoint.Length > 3000 || !Uri.TryCreate(input.Endpoint, UriKind.Absolute, out var uri)
            || !Allowed(uri) || !TimeOnly.TryParseExact(input.Time,"HH:mm",out _)
            || input.Zone is not {Length: <= 80} || !TimeZoneInfo.TryFindSystemTimeZoneById(input.Zone,out _)))
            return Results.BadRequest("Проверьте время и поддержку push в браузере.");

        using var db = database.Open();
        using var cmd = db.Query("""
            UPDATE sessions SET endpoint=$endpoint, reminder=$time, zone=$zone, sent=NULL
            WHERE token=$token AND expires>unixepoch()
            """, ("$endpoint",input.Endpoint), ("$time",input.Endpoint == null ? null : input.Time),
            ("$zone",input.Endpoint == null ? null : input.Zone), ("$token",Database.Token(context)));
        try { return cmd.ExecuteNonQuery() == 1 ? Results.Ok() : Results.Unauthorized(); }
        catch (Microsoft.Data.Sqlite.SqliteException e) when (e.SqliteErrorCode == 19)
        {
            return Results.Conflict("Обновите подписку на этом устройстве.");
        }
    }

    // Empty Web Push message. The service worker supplies generic text locally.
    HttpRequestMessage CreatePush(Uri endpoint)
    {
        var header = WebEncoders.Base64UrlEncode("""{"typ":"JWT","alg":"ES256"}"""u8.ToArray());
        var claims = WebEncoders.Base64UrlEncode(JsonSerializer.SerializeToUtf8Bytes(new {
            aud = endpoint.GetLeftPart(UriPartial.Authority),
            exp = DateTimeOffset.UtcNow.AddHours(1).ToUnixTimeSeconds(), sub = "https://amgdl.ru"
        }));
        var token = $"{header}.{claims}";
        var signature = key.SignData(Encoding.ASCII.GetBytes(token),HashAlgorithmName.SHA256);
        var request = new HttpRequestMessage(HttpMethod.Post, endpoint);
        request.Headers.Add("TTL","1800");
        request.Headers.TryAddWithoutValidation("Authorization",
            $"vapid t={token}.{WebEncoders.Base64UrlEncode(signature)}, k={PublicKey}");
        return request;
    }

    List<(string Endpoint,string Day)> Due()
    {
        var now = DateTimeOffset.UtcNow;
        using var db = database.Open();
        using var query = db.Query("""
            SELECT endpoint,reminder,zone,sent FROM sessions
            WHERE endpoint IS NOT NULL AND expires>unixepoch()
            """);
        using var row = query.ExecuteReader();
        var due = new List<(string,string)>();
        while (row.Read())
        {
            if (!TimeZoneInfo.TryFindSystemTimeZoneById(row.GetString(2),out var zone)) continue;
            var local = TimeZoneInfo.ConvertTime(now,zone);
            var delay = local.TimeOfDay - TimeSpan.Parse(row.GetString(1));
            var day = local.ToString("yyyy-MM-dd");
            if (delay.TotalMinutes is >= 0 and < 10 && (row.IsDBNull(3) || row.GetString(3) != day))
                due.Add((row.GetString(0),day));
        }
        return due;
    }

    async Task Send(string endpoint, string day, CancellationToken stop)
    {
        try
        {
            using var request = CreatePush(new Uri(endpoint));
            using var response = await client.SendAsync(request, stop);
            var stale = response.StatusCode is HttpStatusCode.NotFound or HttpStatusCode.Gone;
            if (!response.IsSuccessStatusCode && !stale)
            {
                log.LogWarning("Push service returned {Status}",response.StatusCode);
                return;
            }
            using var db = database.Open();
            using var update = db.Query("""
                UPDATE sessions SET sent=$day, endpoint=$url, reminder=CASE WHEN $url IS NULL THEN NULL ELSE reminder END
                WHERE endpoint=$endpoint
                """, ("$day",day), ("$url",stale ? null : endpoint), ("$endpoint",endpoint));
            update.ExecuteNonQuery();
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException)
        {
            log.LogWarning("Push service unavailable");
        }
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromMinutes(1));
        do
        {
            try
            {
                foreach (var (endpoint,day) in Due())
                    await Send(endpoint,day,stoppingToken);
            }
            catch (Exception ex) when (!stoppingToken.IsCancellationRequested)
            {
                log.LogError("Reminder check failed ({Error})",ex.GetType().Name);
            }
        } while (await timer.WaitForNextTickAsync(stoppingToken));
    }

    public override void Dispose()
    {
        client.Dispose();
        key.Dispose();
        base.Dispose();
    }
}

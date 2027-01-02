using Microsoft.Data.Sqlite;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

sealed class Database
{
    readonly string connectionString;
    public string Folder { get; }

    public Database(IConfiguration config)
    {
        Folder = Directory.CreateDirectory(config["DataDir"] ?? "data").FullName;
        connectionString = new SqliteConnectionStringBuilder {
            DataSource = Path.Combine(Folder, "planner.db"), ForeignKeys = true
        }.ToString();
        using var db = Open();
        using var schema = db.Query("""
            CREATE TABLE IF NOT EXISTS users (
                id TEXT PRIMARY KEY, recovery TEXT NOT NULL UNIQUE,
                plan TEXT, revision INTEGER NOT NULL DEFAULT 0
            );
            CREATE TABLE IF NOT EXISTS passkeys (
                id BLOB PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                public_key BLOB NOT NULL, counter INTEGER NOT NULL,
                device TEXT NOT NULL, created INTEGER NOT NULL DEFAULT (unixepoch())
            );
            CREATE INDEX IF NOT EXISTS keys_owner ON passkeys(user_id);
            CREATE TABLE IF NOT EXISTS sessions (
                token TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                id TEXT NOT NULL UNIQUE, device TEXT NOT NULL, created INTEGER NOT NULL DEFAULT (unixepoch()),
                expires INTEGER NOT NULL, can_enroll_until INTEGER NOT NULL,
                endpoint TEXT UNIQUE, zone TEXT
            );
            CREATE INDEX IF NOT EXISTS sessions_owner ON sessions(user_id);
            CREATE INDEX IF NOT EXISTS expires_idx ON sessions(expires);
            CREATE TABLE IF NOT EXISTS notification_settings (
                user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
                settings TEXT NOT NULL, version INTEGER NOT NULL
            );
            CREATE TABLE IF NOT EXISTS notification_devices (
                session_id TEXT PRIMARY KEY REFERENCES sessions(id) ON DELETE CASCADE,
                settings TEXT NOT NULL, p256dh TEXT NOT NULL, auth TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS notification_history (
                session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
                tag TEXT NOT NULL, created INTEGER NOT NULL DEFAULT (unixepoch()),
                PRIMARY KEY(session_id,tag)
            );
            CREATE INDEX IF NOT EXISTS notification_expiry ON notification_history(created);
            CREATE TABLE IF NOT EXISTS pairing (
                ticket TEXT PRIMARY KEY, browser TEXT NOT NULL UNIQUE, code TEXT NOT NULL,
                device TEXT NOT NULL, expires INTEGER NOT NULL,
                approved_by BLOB REFERENCES passkeys(id) ON DELETE CASCADE,
                enroll INTEGER NOT NULL DEFAULT 0
            );
            CREATE INDEX IF NOT EXISTS pairing_expiry ON pairing(expires);
            """);
        schema.ExecuteNonQuery();
        // Discard daily subscriptions without touching accounts, sessions or plans.
        using var legacy = db.Query("SELECT 1 FROM pragma_table_info('sessions') WHERE name='reminder'");
        if (legacy.ExecuteScalar()!=null)
        {
            using var tx = db.BeginTransaction();
            using var clear = tx.Query("""
                UPDATE sessions SET endpoint=NULL,zone=NULL,reminder=NULL,sent=NULL;
                ALTER TABLE sessions DROP COLUMN reminder;
                ALTER TABLE sessions DROP COLUMN sent;
                """);
            clear.ExecuteNonQuery();
            tx.Commit();
        }
    }

    public SqliteConnection Open()
    {
        var db = new SqliteConnection(connectionString);
        db.Open();
        return db;
    }

    public const string Cookie = "amgdl_session";
    public static string RandomId() => Convert.ToHexString(RandomNumberGenerator.GetBytes(24));
    public static string Hash(string value) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(value)));
    public static string Token(HttpContext context) => Hash(context.Request.Cookies[Cookie] ?? "");

    public static string Device(HttpContext context)
    {
        var ua = context.Request.Headers.UserAgent.ToString();
        var os = ua.Contains("iPhone") ? "iPhone" : ua.Contains("iPad") ? "iPad" :
            ua.Contains("Android") ? "Android" : ua.Contains("Windows") ? "Windows" :
            ua.Contains("Macintosh") ? "macOS" : ua.Contains("Linux") ? "Linux" : "Устройство";
        var browser = ua.Contains("Edg") ? "Edge" : ua.Contains("Firefox") || ua.Contains("FxiOS") ? "Firefox" :
            ua.Contains("Chrome") || ua.Contains("CriOS") ? "Chrome" : ua.Contains("Safari") ? "Safari" : "Браузер";
        return $"{browser} · {os}";
    }

    public static CookieOptions Options(HttpContext ctx, TimeSpan lifetime) => new() {
        HttpOnly = true, Secure = ctx.Request.Host.Host != "localhost" || ctx.Request.IsHttps,
        SameSite = SameSiteMode.Lax, MaxAge = lifetime, Path = "/"
    };

    public static string? Owner(SqliteConnection db, HttpContext ctx, SqliteTransaction? tx = null)
    {
        using var find = db.Query("SELECT user_id FROM sessions WHERE token=$t AND expires>unixepoch()", ("$t",Token(ctx)));
        find.Transaction = tx;
        return find.ExecuteScalar() as string;
    }

    public static void SignIn(SqliteTransaction tx, HttpContext ctx, string user, bool enroll)
    {
        var secret = RandomId();
        var duration = TimeSpan.FromDays(90);
        using var login = tx.Query("""
            DELETE FROM sessions WHERE token=$old OR expires<=unixepoch();
            INSERT INTO sessions(token,user_id,id,device,expires,can_enroll_until)
            VALUES ($token,$user,$id,$device,unixepoch()+$duration,unixepoch()+$window);
            """, ("$user",user), ("$old", Token(ctx)), ("$token",Hash(secret)), ("$id",RandomId()),
            ("$device",Device(ctx)), ("$duration",(long)duration.TotalSeconds), ("$window",enroll ? 300 : 0));
        login.ExecuteNonQuery();
        ctx.Response.Cookies.Append(Cookie,secret,Options(ctx,duration));
    }

    public IResult GetPlan(HttpContext context, long? since, string? owner, long? notifications, string publicKey)
    {
        using var db = Open();
        using var query = db.Query("""
            SELECT s.user_id,revision,plan,zone,n.settings,coalesce(n.version,0),d.settings
            FROM sessions s JOIN users ON s.user_id=users.id
            LEFT JOIN notification_settings n ON n.user_id=s.user_id
            LEFT JOIN notification_devices d ON d.session_id=s.id AND s.endpoint IS NOT NULL
            WHERE token=$token AND expires>unixepoch()
            """, ("$token", Token(context)));
        using var row = query.ExecuteReader();
        if (!row.Read()) return Results.Unauthorized();
        if (row.GetString(0)==owner && row.GetInt64(1)==since && row.GetInt64(5)==notifications) return Results.NoContent();
        return Results.Ok(new {
            id = row.GetString(0), revision = row.GetInt64(1),
            plan = row.IsDBNull(2) ? null : row.GetString(2),
            zone = row.IsDBNull(3) ? null : row.GetString(3),
            settings = row.IsDBNull(4) ? new NotificationSettings() : JsonSerializer.Deserialize<NotificationSettings>(row.GetString(4)),
            notificationsVersion = row.GetInt64(5),
            enabled = !row.IsDBNull(6),
            device = row.IsDBNull(6) ? new DeviceSettings() : JsonSerializer.Deserialize<DeviceSettings>(row.GetString(6)),
            publicKey
        });
    }

    public IResult SavePlan(HttpContext context, PlanUpdate input)
    {
        if (input.Plan.ValueKind != JsonValueKind.Object ||
            !input.Plan.TryGetProperty("goals",out var goals) || goals.ValueKind != JsonValueKind.Array ||
            !input.Plan.TryGetProperty("tasks",out var tasks) || tasks.ValueKind != JsonValueKind.Array ||
            !input.Plan.TryGetProperty("reviews",out var reviews) || reviews.ValueKind != JsonValueKind.Object ||
            goals.EnumerateArray().Any(g=>g.ValueKind!=JsonValueKind.Object || g.TryGetProperty("example",out _)))
            return Results.BadRequest("Проверьте данные плана.");
        using var db = Open();
        using var query = db.Query("""
            UPDATE users SET plan=$plan,revision=revision+1
            WHERE id=$owner AND id=(SELECT user_id FROM sessions WHERE token=$token AND expires>unixepoch())
            AND revision=$rev
            """, ("$plan",input.Plan.GetRawText()), ("$owner",input.Owner), ("$rev",input.Revision), ("$token",Token(context)));
        if (query.ExecuteNonQuery() == 1) return Results.Ok();
        return Owner(db,context)==input.Owner ? Results.Conflict() : Results.Unauthorized();
    }

    public IResult Logout(HttpContext context)
    {
        using var db = Open();
        using var query = db.Query("DELETE FROM sessions WHERE token=$token", ("$token",Token(context)));
        query.ExecuteNonQuery();
        context.Response.Cookies.Delete(Cookie, new CookieOptions { Path = "/" });
        return Results.NoContent();
    }
}

record PlanUpdate(long Revision, string Owner, JsonElement Plan);

static class Sql
{
    public static SqliteCommand Query(this SqliteTransaction tx, string sql, params (string Key,object? Value)[] args)
    {
        var cmd = tx.Connection!.Query(sql,args);
        cmd.Transaction = tx;
        return cmd;
    }

    public static SqliteCommand Query(this SqliteConnection db, string sql, params (string Key,object? Value)[] args)
    {
        var cmd = db.CreateCommand();
        cmd.CommandText = sql;
        foreach (var (key,value) in args) cmd.Parameters.AddWithValue(key, value ?? DBNull.Value);
        return cmd;
    }
}

using Microsoft.Data.Sqlite;
using System.Security.Cryptography;
using System.Text;

sealed class Database
{
    readonly string connectionString;
    public string Folder { get; }

    public Database(IConfiguration config)
    {
        Folder = Directory.CreateDirectory(config["DataDir"] ?? "data").FullName;
        connectionString = new SqliteConnectionStringBuilder {
            DataSource = Path.Combine(Folder, "amgdl.db"), ForeignKeys = true
        }.ToString();
        using var db = Open();
        using var schema = db.Query("""
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE,
                plan TEXT, revision INTEGER NOT NULL DEFAULT 0
            );
            CREATE TABLE IF NOT EXISTS sessions (
                token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id),
                expires INTEGER NOT NULL,
                endpoint TEXT UNIQUE, reminder TEXT, zone TEXT, sent TEXT
            );
            CREATE INDEX IF NOT EXISTS expires_idx ON sessions(expires);
            """);
        schema.ExecuteNonQuery();
    }

    public SqliteConnection Open()
    {
        var db = new SqliteConnection(connectionString);
        db.Open();
        return db;
    }

    public const string Cookie = "amgdl_session";
    public static string Token(HttpContext context) =>
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(context.Request.Cookies[Cookie] ?? "")));

    public void SignIn(HttpContext context, string email, bool development)
    {
        using var db = Open();
        var secret = Convert.ToHexString(RandomNumberGenerator.GetBytes(32));
        var expires = DateTimeOffset.UtcNow.AddDays(90);
        using var login = db.Query("""
            INSERT OR IGNORE INTO users(email) VALUES ($email);
            DELETE FROM sessions WHERE token=$old OR expires<=unixepoch();
            INSERT INTO sessions(token,user_id,expires) SELECT $token,id,$expires FROM users WHERE email=$email;
            """, ("$email",email), ("$old", Token(context)), ("$expires",expires.ToUnixTimeSeconds()),
            ("$token", Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(secret)))));
        login.ExecuteNonQuery();
        context.Response.Cookies.Append(Cookie, secret, new CookieOptions {
            HttpOnly = true, Secure = !development || context.Request.IsHttps,
            SameSite = SameSiteMode.Lax, Expires = expires, Path = "/"
        });
    }

    public IResult GetPlan(HttpContext context, long? since, string publicKey)
    {
        using var db = Open();
        using var query = db.Query("""
            SELECT email,revision,CASE WHEN revision != $since THEN plan END,reminder,zone
            FROM sessions JOIN users ON user_id=id WHERE token=$token AND expires>unixepoch()
            """, ("$token", Token(context)), ("$since",since ?? -1));
        using var row = query.ExecuteReader();
        if (!row.Read()) return Results.Unauthorized();
        if (row.GetInt64(1) == since) return Results.NoContent();
        return Results.Ok(new {
            email = row.GetString(0), revision = row.GetInt64(1),
            plan = row.IsDBNull(2) ? null : row.GetString(2),
            reminder = row.IsDBNull(3) ? null : row.GetString(3),
            zone = row.IsDBNull(4) ? null : row.GetString(4),
            publicKey
        });
    }

    public IResult SavePlan(HttpContext context, PlanUpdate input)
    {
        if (input.Plan.ValueKind != System.Text.Json.JsonValueKind.Object ||
            !input.Plan.TryGetProperty("goals",out var goals) || goals.ValueKind != System.Text.Json.JsonValueKind.Array ||
            !input.Plan.TryGetProperty("tasks",out var tasks) || tasks.ValueKind != System.Text.Json.JsonValueKind.Array)
            return Results.BadRequest();
        using var db = Open();
        using var query = db.Query("""
            UPDATE users SET plan=$plan,revision=revision+1
            WHERE email=$email AND id=(SELECT user_id FROM sessions WHERE token=$token AND expires>unixepoch())
            AND revision=$rev
            """, ("$plan",input.Plan.GetRawText()), ("$email",input.Email), ("$rev",input.Revision), ("$token",Token(context)));
        return query.ExecuteNonQuery() == 1 ? Results.Ok() : Results.Conflict();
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

record PlanUpdate(long Revision, string Email, System.Text.Json.JsonElement Plan);

static class Sql
{
    public static SqliteCommand Query(this SqliteConnection db, string sql, params (string Key,object? Value)[] args)
    {
        var cmd = db.CreateCommand();
        cmd.CommandText = sql;
        foreach (var (key,value) in args) cmd.Parameters.AddWithValue(key, value ?? DBNull.Value);
        return cmd;
    }
}

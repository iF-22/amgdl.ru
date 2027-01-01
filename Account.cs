using Microsoft.Data.Sqlite;
using System.Security.Cryptography;

record SessionId(string Id);

sealed class Account(Database database)
{
    public static string NewCode()
    {
        const string alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
        return string.Join('-',Enumerable.Range(0,6).Select(_ => RandomNumberGenerator.GetString(alphabet,4)));
    }

    public static string CodeHash(string? code) =>
        Database.Hash((code ?? "").Replace("-","").Replace(" ","").Trim().ToUpperInvariant());

    public static bool CanEnroll(SqliteConnection db,HttpContext ctx)
    {
        using var query = db.Query("""
            SELECT 1 FROM sessions WHERE token=$t AND expires>unixepoch() AND can_enroll_until>unixepoch()
            """, ("$t",Database.Token(ctx)));
        return query.ExecuteScalar()!=null;
    }

    public IResult Details(HttpContext ctx)
    {
        using var db = database.Open();
        var user = Database.Owner(db,ctx);
        if (user==null) return Results.Unauthorized();
        using var keys = db.Query("SELECT hex(id),device,created FROM passkeys WHERE user_id=$u ORDER BY created", ("$u",user));
        using var devices = db.Query("""
            SELECT id,device,created,token=$t FROM sessions WHERE user_id=$u AND expires>unixepoch() ORDER BY created DESC
            """, ("$t",Database.Token(ctx)), ("$u",user));
        var passkeys = new List<object>();
        var sessions = new List<object>();
        using (var row = keys.ExecuteReader())
            while (row.Read()) passkeys.Add(new {id=row.GetString(0),device=row.GetString(1),created=row.GetInt64(2)});
        using (var row = devices.ExecuteReader())
            while (row.Read()) sessions.Add(new {id=row.GetString(0),device=row.GetString(1),created=row.GetInt64(2),current=row.GetBoolean(3)});
        return Results.Ok(new {passkeys,sessions,canEnroll=CanEnroll(db,ctx)});
    }

    public IResult Revoke(HttpContext ctx, SessionId request)
    {
        using var db = database.Open();
        using var cmd = db.Query("""
            DELETE FROM sessions WHERE id=$id AND token<>$t AND user_id=(
                SELECT user_id FROM sessions WHERE token=$t AND expires>unixepoch())
            """, ("$id",request.Id), ("$t",Database.Token(ctx)));
        return cmd.ExecuteNonQuery()==1 ? Results.NoContent() : Results.NotFound("Сеанс уже завершён.");
    }

    // All operations below require a fresh assertion bound to this specific operation.
    public static IResult Manage(SqliteTransaction tx,HttpContext ctx,string user,string action,string? keyId)
    {
        if (action=="renew")
        {
            var code = NewCode();
            using var update = tx.Query("UPDATE users SET recovery=$hash WHERE id=$u", ("$hash",CodeHash(code)), ("$u",user));
            update.ExecuteNonQuery();
            return Results.Ok(new {code});
        }
        if (action=="remove")
        {
            using var remove = tx.Query("""
                DELETE FROM passkeys WHERE hex(id)=$id AND user_id=$u AND
                (SELECT count(*) FROM passkeys WHERE user_id=$u)>1
                """, ("$u",user), ("$id",keyId));
            return remove.ExecuteNonQuery()==1 ? Results.NoContent() : Results.Conflict("Нельзя удалить последний ключ.");
        }
        if (action=="delete")
        {
            using var delete = tx.Query("DELETE FROM users WHERE id=$u", ("$u",user));
            delete.ExecuteNonQuery();
            ctx.Response.Cookies.Delete(Database.Cookie);
            return Results.NoContent();
        }
        if (action=="authorize")
        {
            using var allow = tx.Query("UPDATE sessions SET can_enroll_until=unixepoch()+300 WHERE token=$t", ("$t",Database.Token(ctx)));
            allow.ExecuteNonQuery();
            return Results.NoContent();
        }
        return Results.BadRequest();
    }
}

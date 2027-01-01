using Microsoft.Data.Sqlite;
using System.Security.Cryptography;

record Ticket(string TicketId);

sealed class Pairing(Database database)
{
    const string Browser = "amgdl_pair";
    public static IResult Expired() => Results.Json("QR-код недействителен. Запросите новый на компьютере.",statusCode:410);

    public IResult Create(HttpContext ctx)
    {
        using var db = database.Open();
        var ticket = Database.RandomId();
        var secret = Database.RandomId();
        var code = RandomNumberGenerator.GetInt32(10000).ToString("D4");
        using var create = db.Query("""
            DELETE FROM pairing WHERE expires<=unixepoch() OR browser=$old;
            INSERT INTO pairing(ticket,browser,code,device,expires) VALUES($id,$browser,$code,$device,unixepoch()+60);
            """, ("$old",Database.Hash(ctx.Request.Cookies[Browser] ?? "")), ("$id",ticket),
            ("$browser",Database.Hash(secret)), ("$code",code), ("$device",Database.Device(ctx)));
        create.ExecuteNonQuery();
        ctx.Response.Cookies.Append(Browser,secret,Database.Options(ctx,TimeSpan.FromSeconds(65)));
        return Results.Ok(new { ticket, code });
    }

    public IResult Inspect(Ticket request)
    {
        using var db = database.Open();
        using var cmd = db.Query("""
            SELECT code,device FROM pairing WHERE ticket=$id AND expires>unixepoch() AND approved_by IS NULL
            """, ("$id",request.TicketId));
        using var row = cmd.ExecuteReader();
        return row.Read() ? Results.Ok(new {code=row.GetString(0),device=row.GetString(1)}) : Expired();
    }

    public IResult Deny(Ticket request)
    {
        using var db = database.Open();
        using var cmd = db.Query("DELETE FROM pairing WHERE ticket=$id AND approved_by IS NULL", ("$id",request.TicketId));
        cmd.ExecuteNonQuery();
        return Results.NoContent();
    }

    public static IResult Approve(SqliteTransaction tx,string? ticket,byte[] key,bool enroll)
    {
        using var cmd = tx.Query("""
            UPDATE pairing SET approved_by=$key,enroll=$enroll
            WHERE ticket=$id AND expires>unixepoch() AND approved_by IS NULL
            """, ("$key",key), ("$enroll",enroll), ("$id",ticket));
        return cmd.ExecuteNonQuery()==1 ? Results.NoContent() : Expired();
    }

    // Only the browser that requested the QR has the second, HttpOnly secret.
    public IResult Poll(HttpContext ctx, Ticket request)
    {
        if (ctx.Request.Cookies[Browser] is not string secret) return Expired();
        using var db = database.Open();
        using var tx = db.BeginTransaction();
        using var cmd = tx.Query("""
            SELECT user_id,enroll FROM pairing LEFT JOIN passkeys ON approved_by=passkeys.id
            WHERE ticket=$id AND browser=$secret AND expires>unixepoch()
            """, ("$id",request.TicketId), ("$secret",Database.Hash(secret)));
        string user;
        bool enroll;
        using (var row=cmd.ExecuteReader())
        {
            if (!row.Read()) return Expired();
            if (row.IsDBNull(0)) return Results.NoContent();
            user = row.GetString(0);
            enroll = row.GetBoolean(1);
        }
        using var consume = tx.Query("DELETE FROM pairing WHERE ticket=$id", ("$id",request.TicketId));
        consume.ExecuteNonQuery();
        Database.SignIn(tx,ctx,user,enroll);
        tx.Commit();
        ctx.Response.Cookies.Delete(Browser);
        return Results.Ok(new {enroll});
    }
}

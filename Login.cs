using Fido2NetLib;
using Fido2NetLib.Objects;
using Microsoft.Data.Sqlite;
using System.Text.Json;

record BeginRequest(string Action, string? Code, string? Ticket, string? KeyId, bool Enroll = false);

sealed class Login(Database database, Fido2 fido, ILogger<Login> log)
{
    const string Cookie = "amgdl_challenge";
    static readonly TimeSpan Lifetime = TimeSpan.FromMinutes(3);
    record Challenge(string Action, string? User, string Session, string? Recovery, string? Target, bool Enroll,
        CredentialCreateOptions? Creation, AssertionOptions? Assertion, DateTimeOffset Expires);

    // One instance of Kestrel. Challenges are consumed before verification, even on failure.
    readonly Dictionary<string,Challenge> pending = new();
    readonly Queue<(string Id, DateTimeOffset Expires)> expiry = new();

    static IResult Invalid() => Results.BadRequest("Не удалось подтвердить ключ. Попробуйте ещё раз.");
    static IResult InvalidCode() => Results.BadRequest("Неверный или использованный код восстановления.");

    public IResult Begin(HttpContext ctx, BeginRequest request)
    {
        using var db = database.Open();
        var action = request.Action;
        string? user = Database.Owner(db,ctx);
        string? recovery = null;
        switch (action)
        {
            case "register":
                if (user!=null) return Results.Conflict("Вы уже вошли. Обновите страницу.");
                user = Database.RandomId();
                break;
            case "recover":
                recovery = Account.CodeHash(request.Code);
                using (var find = db.Query("SELECT id FROM users WHERE recovery=$hash", ("$hash",recovery)))
                    user = find.ExecuteScalar() as string;
                if (user==null) return InvalidCode();
                break;
            case "login":
                user = null;
                break;
            case "pair":
                using (var find = db.Query("""
                    SELECT 1 FROM pairing WHERE ticket=$id AND expires>unixepoch() AND approved_by IS NULL
                    """, ("$id",request.Ticket)))
                    if (find.ExecuteScalar()==null) return Pairing.Expired();
                break;
            case "add":
                if (user==null) return Results.Unauthorized();
                if (!Account.CanEnroll(db,ctx)) return Results.Json("Подтвердите доступ действующим ключом.",statusCode:403);
                break;
            case "delete" or "renew" or "remove" or "authorize":
                if (user==null) return Results.Unauthorized();
                break;
            default: return Results.BadRequest();
        }

        var credentials = new List<PublicKeyCredentialDescriptor>();
        if (user!=null && action is not ("register" or "recover"))
        {
            using var keys = db.Query("SELECT id FROM passkeys WHERE user_id=$u", ("$u",user));
            using var rows = keys.ExecuteReader();
            while (rows.Read()) credentials.Add(new((byte[])rows[0]));
            if (action=="add" && credentials.Count>=16) return Results.Conflict("Сначала удалите один из старых ключей.");
        }
        CredentialCreateOptions? creation = null;
        AssertionOptions? assertion = null;
        if (action is "register" or "add" or "recover")
        {
            var name = $"Амигдала · {user![..6]}";
            creation = fido.RequestNewCredential(new() {
                User = new() { Id=Convert.FromHexString(user), Name=name, DisplayName=name },
                ExcludeCredentials=credentials,
                AuthenticatorSelection = new() {
                    ResidentKey=ResidentKeyRequirement.Required, UserVerification=UserVerificationRequirement.Required
                },
                PubKeyCredParams=[PubKeyCredParam.ES256,PubKeyCredParam.RS256]
            });
        }
        else
        {
            assertion = fido.GetAssertionOptions(credentials,UserVerificationRequirement.Required);
        }

        var now = DateTimeOffset.UtcNow;
        var id = Database.RandomId();
        var challenge = new Challenge(action,user,Database.Token(ctx),recovery,action=="pair" ? request.Ticket : request.KeyId,
            request.Enroll,creation,assertion,now+Lifetime);
        lock (pending)
        {
            while (expiry.TryPeek(out var old) && old.Expires<=now) pending.Remove(expiry.Dequeue().Id);
            if (expiry.Count>=4096) return Results.StatusCode(429);
            expiry.Enqueue((id,challenge.Expires));
            pending[id]=challenge;
        }
        ctx.Response.Cookies.Append(Cookie,id,Database.Options(ctx,Lifetime));
        return Results.Content(creation?.ToJson() ?? assertion!.ToJson(),"application/json");
    }

    public async Task<IResult> Finish(HttpContext ctx, JsonElement response)
    {
        Challenge? challenge;
        lock (pending)
        {
            if (!pending.Remove(ctx.Request.Cookies[Cookie] ?? "",out challenge) ||
                challenge.Expires<=DateTimeOffset.UtcNow || challenge.Session!=Database.Token(ctx))
                return Results.BadRequest("Запрос истёк. Начните заново.");
        }
        ctx.Response.Cookies.Delete(Cookie);
        try
        {
            using var db = database.Open();
            if (challenge.Creation!=null)
                return await Create(db,ctx,challenge,response.Deserialize<AuthenticatorAttestationRawResponse>()!);
            return await Assert(db,ctx,challenge,response.Deserialize<AuthenticatorAssertionRawResponse>()!);
        }
        catch (Exception ex) when (ex is not (SqliteException or OperationCanceledException))
        {
            // Decoders also throw on malformed CBOR, JSON, or unsupported credentials.
            log.LogWarning("Passkey verification rejected ({Error})",ex.GetType().Name);
            return Invalid();
        }
    }

    async Task<IResult> Create(SqliteConnection db,HttpContext ctx,Challenge challenge,AuthenticatorAttestationRawResponse response)
    {
        var key = await fido.MakeNewCredentialAsync(new() {
            OriginalOptions=challenge.Creation!, AttestationResponse=response,
            IsCredentialIdUniqueToUserCallback=(args,_)=>{
                using var existing = db.Query("SELECT 1 FROM passkeys WHERE id=$id", ("$id",args.CredentialId));
                return Task.FromResult(existing.ExecuteScalar()==null);
            }
        },ctx.RequestAborted);
        var user = challenge.User!;
        string? code = null;
        using var tx = db.BeginTransaction();
        if (challenge.Action=="add")
        {
            using var consume = tx.Query("""
                UPDATE sessions SET can_enroll_until=0 WHERE user_id=$u AND token=$t
                    AND expires>unixepoch() AND can_enroll_until>unixepoch()
                """, ("$u",user), ("$t",challenge.Session));
            if (consume.ExecuteNonQuery()!=1) return Results.Unauthorized();
        }
        else
        {
            code = Account.NewCode();
            if (challenge.Action=="recover")
            {
                // A cancelled prompt must leave the old code and keys intact.
                using var rotate = tx.Query("UPDATE users SET recovery=$new WHERE id=$u AND recovery=$old",
                    ("$new",Account.CodeHash(code)), ("$u",user), ("$old",challenge.Recovery));
                if (rotate.ExecuteNonQuery()!=1) return InvalidCode();
                using var revoke = tx.Query("DELETE FROM sessions WHERE user_id=$u; DELETE FROM passkeys WHERE user_id=$u", ("$u",user));
                revoke.ExecuteNonQuery();
            }
            else
            {
                using var create = tx.Query("INSERT INTO users(id,recovery) VALUES($u,$hash)", ("$u",user), ("$hash",Account.CodeHash(code)));
                create.ExecuteNonQuery();
            }
        }
        using var add = tx.Query("""
            INSERT OR IGNORE INTO passkeys(id,user_id,public_key,counter,device) VALUES($id,$u,$key,$counter,$device)
            """, ("$id",key.Id), ("$u",user), ("$key",key.PublicKey), ("$counter",key.SignCount), ("$device",Database.Device(ctx)));
        if (add.ExecuteNonQuery()!=1) return Invalid();
        if (code!=null) Database.SignIn(tx,ctx,user,true);
        tx.Commit();
        return Results.Ok(new {code});
    }

    async Task<IResult> Assert(SqliteConnection db,HttpContext ctx,Challenge challenge,AuthenticatorAssertionRawResponse response)
    {
        using var find = db.Query("SELECT user_id,public_key,counter FROM passkeys WHERE id=$id", ("$id",response.RawId));
        string user;
        byte[] publicKey;
        uint counter;
        using (var row=find.ExecuteReader())
        {
            if (!row.Read()) return Invalid();
            user=row.GetString(0);
            publicKey=(byte[])row[1];
            counter=(uint)row.GetInt64(2);
        }
        if (challenge.User!=null && user!=challenge.User) return Invalid();
        if (challenge.User==null && response.Response.UserHandle is not {Length:>0}) return Invalid();
        var result = await fido.MakeAssertionAsync(new() {
            OriginalOptions=challenge.Assertion!, AssertionResponse=response,
            StoredPublicKey=publicKey, StoredSignatureCounter=counter,
            IsUserHandleOwnerOfCredentialIdCallback=(args,_)=>Task.FromResult(
                args.UserHandle.AsSpan().SequenceEqual(Convert.FromHexString(user)) &&
                args.CredentialId.AsSpan().SequenceEqual(response.RawId))
        },ctx.RequestAborted);
        using var tx = db.BeginTransaction();
        if (challenge.User!=null && Database.Owner(db,ctx,tx)!=user) return Results.Unauthorized();
        using var update = tx.Query("""
            UPDATE passkeys SET counter=$new WHERE id=$id AND user_id=$u AND counter=$old AND public_key=$key
            """, ("$new",result.SignCount), ("$id",response.RawId), ("$u",user), ("$old",counter), ("$key",publicKey));
        if (update.ExecuteNonQuery()!=1) return Invalid();
        IResult outcome;
        if (challenge.Action=="login")
        {
            Database.SignIn(tx,ctx,user,true);
            outcome=Results.NoContent();
        }
        else if (challenge.Action=="pair") outcome=Pairing.Approve(tx,challenge.Target,response.RawId,challenge.Enroll);
        else outcome=Account.Manage(tx,ctx,user,challenge.Action,challenge.Target);
        tx.Commit();
        return outcome;
    }
}

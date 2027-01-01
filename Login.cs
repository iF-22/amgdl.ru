using System.Net;
using System.Net.Mail;
using System.Security.Cryptography;

record LoginRequest(string Email, string? Code);

sealed class Login(IConfiguration config, IWebHostEnvironment env, Database db, ILogger<Login> log)
{
    record Challenge(string Code, DateTimeOffset Sent, int Tries = 5);
    readonly Dictionary<string,Challenge> pending = new();
    readonly Queue<DateTimeOffset> sends = new();

    public async Task<IResult> RequestCode(LoginRequest input)
    {
        var email = input.Email?.Trim().ToLowerInvariant();
        if (email is not {Length: <= 254} || !MailAddress.TryCreate(email, out var address) ||
            address.Address != email || !address.Host.Contains('.') || email.Any(char.IsControl))
            return Results.BadRequest("Проверьте адрес почты.");

        var console = env.IsDevelopment() && config.GetValue<bool>("Mail:Console");
        var localPostfix = config.GetValue<bool>("Mail:LocalPostfix");
        if (!console && ((!localPostfix && string.IsNullOrWhiteSpace(config["Mail:Host"])) || !MailAddress.TryCreate(config["Mail:From"], out _)))
            return Results.Json("Отправка писем ещё не настроена.", statusCode:503);

        var now = DateTimeOffset.UtcNow;
        var challenge = new Challenge(RandomNumberGenerator.GetInt32(1_000_000).ToString("D6"), now);
        lock (pending)
        {
            foreach (var key in pending.Where(x => x.Value.Sent <= now.AddMinutes(-10)).Select(x => x.Key).ToArray())
                pending.Remove(key);
            while (sends.TryPeek(out var sent) && sent <= now.AddMinutes(-1)) sends.Dequeue();
            if (sends.Count >= 30 || (pending.TryGetValue(email, out var current) && current.Sent > now.AddMinutes(-1)))
                return Results.Json("Подождите минуту перед повторной отправкой.", statusCode:429);
            pending[email] = challenge;
            sends.Enqueue(now);
        }
        if (console)
        {
            log.LogInformation("Локальная разработка. Код для {Email} — {Code}", email, challenge.Code);
            return Results.Ok();
        }
        try
        {
            // The sidecar only listens on loopback in this container's network namespace.
            using var smtp = localPostfix
                ? new SmtpClient("127.0.0.1", 25)
                : new SmtpClient(config["Mail:Host"], config.GetValue("Mail:Port",587)) { EnableSsl = true };
            if (!localPostfix && !string.IsNullOrEmpty(config["Mail:User"]))
                smtp.Credentials = new NetworkCredential(config["Mail:User"],config["Mail:Password"]);
            using var message = new MailMessage(config["Mail:From"]!,email,"Код для входа в Amgdl",
                $"Ваш код — {challenge.Code}. Он действует 10 минут. Никому его не сообщайте. Если вы не запрашивали код, проигнорируйте письмо.");
            using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(15));
            await smtp.SendMailAsync(message, timeout.Token);
            return Results.Ok();
        }
        catch (Exception ex) when (ex is SmtpException or OperationCanceledException or InvalidOperationException)
        {
            log.LogWarning("Не удалось отправить письмо ({Type})",ex.GetType().Name);
            lock (pending) if (pending.GetValueOrDefault(email) == challenge) pending.Remove(email);
            return Results.Json("Не удалось отправить письмо. Попробуйте позже.",statusCode:503);
        }
    }

    public IResult Verify(LoginRequest input, HttpContext context)
    {
        var email = input.Email?.Trim().ToLowerInvariant() ?? "";
        lock (pending)
        {
            if (!pending.TryGetValue(email, out var challenge) || challenge.Sent <= DateTimeOffset.UtcNow.AddMinutes(-10)
                || challenge.Tries == 0) return Results.BadRequest("Запросите новый код.");
            if (challenge.Code != input.Code)
            {
                pending[email] = challenge with { Tries = challenge.Tries - 1 };
                return Results.BadRequest("Неверный код. Проверьте письмо.");
            }
            pending.Remove(email);
        }
        db.SignIn(context,email,env.IsDevelopment());
        return Results.Ok();
    }
}

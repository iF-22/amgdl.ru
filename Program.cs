using Fido2NetLib;
using System.Text.Json;
using System.Threading.RateLimiting;

if (args is ["--healthcheck"])
{
    using var client = new HttpClient { Timeout = TimeSpan.FromSeconds(3) };
    try
    {
        using var response = await client.GetAsync("http://127.0.0.1:8080/health");
        return response.IsSuccessStatusCode ? 0 : 1;
    }
    catch (Exception error) when (error is HttpRequestException or TaskCanceledException)
    {
        Console.Error.WriteLine(error.Message);
        return 1;
    }
}

var builder = WebApplication.CreateBuilder(args);
builder.WebHost.ConfigureKestrel(options => options.AddServerHeader = false);
builder.Services.AddHealthChecks();

builder.WebHost.ConfigureKestrel(o => o.Limits.MaxRequestBodySize = 256 * 1024);
builder.Services.AddSingleton<Database>();
var origin = new Uri(builder.Configuration["WebOrigin"] ?? (builder.Environment.IsDevelopment()
    ? "http://localhost:5173" : "https://amgdl.ru"));
if (origin.Scheme!="https" && !(origin.Scheme=="http" && origin.Host=="localhost"))
    throw new InvalidOperationException("WebOrigin requires HTTPS or localhost.");
var site = origin.GetLeftPart(UriPartial.Authority);
builder.Services.AddSingleton(new Fido2(new Fido2Configuration {
    RPID=origin.Host, RPName="Личные цели", Origins=new HashSet<string>{site}, ChallengeSize=32, Timeout=120000
}));
builder.Services.AddSingleton<Login>();
builder.Services.AddSingleton<Pairing>();
builder.Services.AddSingleton<Account>();
var behindCaddy = builder.Configuration.GetValue<bool>("BehindCaddy");
builder.Services.AddRateLimiter(options=>{
    options.RejectionStatusCode=429;
    options.AddPolicy("auth",context=>{
        var address = context.Connection.RemoteIpAddress;
        if (behindCaddy &&
            System.Net.IPAddress.TryParse(context.Request.Headers["X-Real-IP"],out var forwarded))
            address=forwarded;
        // Polling an existing QR must never exhaust the budget for starting a sign-in.
        var route = context.Request.Path;
        return RateLimitPartition.GetFixedWindowLimiter((address,route),_=>new() {
            PermitLimit=route=="/api/poll" ? 180 : 30, Window=TimeSpan.FromMinutes(1)
        });
    });
});
builder.Services.AddSingleton<Reminders>();
builder.Services.AddHostedService(sp => sp.GetRequiredService<Reminders>());

var app = builder.Build();
app.Use(async (ctx,next)=>{
    ctx.Response.Headers.ContentSecurityPolicy = "frame-ancestors 'self'; base-uri 'self'; object-src 'none'";
    ctx.Response.Headers["Referrer-Policy"]="no-referrer";
    await next();
});
app.UseDefaultFiles();
app.UseStaticFiles();
app.UseRateLimiter();
app.MapHealthChecks("/health");
var api = app.MapGroup("/api");
api.AddEndpointFilter(async (ctx,next) => {
    var http = ctx.HttpContext;
    http.Response.Headers.CacheControl = "no-store";
    if (http.Request.Method != "GET" && !http.Request.HasJsonContentType())
        return Results.StatusCode(415);
    if (http.Request.Method != "GET" && (http.Request.Headers.Origin.ToString()!=site ||
        !string.Equals(http.Request.Host.Host,origin.Host,StringComparison.OrdinalIgnoreCase)))
        return Results.Json("Откройте приложение по адресу "+site,statusCode:403);
    return await next(ctx);
});
var auth = api.MapGroup("/auth").RequireRateLimiting("auth");
auth.MapPost("/begin",(HttpContext ctx, Login login, BeginRequest request)=>login.Begin(ctx,request));
auth.MapPost("/finish",(HttpContext ctx, Login login, JsonElement response)=>login.Finish(ctx,response));
auth.MapPost("/qr",(HttpContext ctx, Pairing pairing)=>pairing.Create(ctx));
auth.MapPost("/inspect",(Pairing pairing,Ticket ticket)=>pairing.Inspect(ticket));
auth.MapPost("/deny",(Pairing pairing,Ticket ticket)=>pairing.Deny(ticket));
api.MapPost("/poll",(HttpContext ctx,Pairing pairing,Ticket ticket)=>pairing.Poll(ctx,ticket)).RequireRateLimiting("auth");
api.MapGet("/account",(HttpContext ctx,Account account)=>account.Details(ctx));
api.MapPost("/revoke",(HttpContext ctx,Account account,SessionId request)=>account.Revoke(ctx,request));
api.MapPost("/logout", (Database db, HttpContext ctx) => db.Logout(ctx));
api.MapGet("/plan", (long? since, string? owner, long? notifications, Database db, Reminders push, HttpContext ctx) =>
    db.GetPlan(ctx,since,owner,notifications,push.PublicKey));
api.MapPut("/plan", (PlanUpdate input, Database db, HttpContext ctx) => db.SavePlan(ctx,input));
api.MapPut("/reminder", (Reminder input, Reminders push, HttpContext ctx) => push.Configure(ctx,input));
api.MapPut("/reminder/zone", (ZoneUpdate input, Reminders push, HttpContext ctx) => push.UpdateZone(ctx,input));
api.MapPost("/reminder/preview", (Reminder input, Reminders push, HttpContext ctx) => push.Preview(ctx,input));
api.MapPost("/reminder/test", (Reminders push, HttpContext ctx) => push.Test(ctx)).RequireRateLimiting("auth");
await app.RunAsync();
return 0;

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
builder.Services.AddSingleton<Login>();
builder.Services.AddSingleton<Reminders>();
builder.Services.AddHostedService(sp => sp.GetRequiredService<Reminders>());

var app = builder.Build();
app.UseDefaultFiles();
app.UseStaticFiles();
app.MapHealthChecks("/health");
var api = app.MapGroup("/api");
api.AddEndpointFilter(async (ctx,next) => {
    var http = ctx.HttpContext;
    http.Response.Headers.CacheControl = "no-store";
    if (http.Request.Method != "GET" && !http.Request.HasJsonContentType())
        return Results.StatusCode(415);
    return await next(ctx);
});
api.MapPost("/code", (LoginRequest request, Login login) => login.RequestCode(request));
api.MapPost("/verify", (LoginRequest request, Login login, HttpContext ctx) => login.Verify(request,ctx));
api.MapPost("/logout", (Database db, HttpContext ctx) => db.Logout(ctx));
api.MapGet("/plan", (long? since, Database db, Reminders push, HttpContext ctx) => db.GetPlan(ctx,since,push.PublicKey));
api.MapPut("/plan", (PlanUpdate input, Database db, HttpContext ctx) => db.SavePlan(ctx,input));
api.MapPut("/reminder", (Reminder input, Reminders push, HttpContext ctx) => push.Configure(ctx,input));
await app.RunAsync();
return 0;

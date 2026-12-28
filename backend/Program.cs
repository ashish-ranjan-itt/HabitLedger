using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using System.Security.Claims;
using System.Threading.RateLimiting;

var builder = WebApplication.CreateBuilder(args);
var connection = builder.Configuration.GetConnectionString("Ledger") ??
    (builder.Environment.IsDevelopment()
        ? @"Server=(localdb)\MSSQLLocalDB;Database=HabitLedgerDev;Integrated Security=true;TrustServerCertificate=true"
        : throw new InvalidOperationException("Configure ConnectionStrings__Ledger"));
builder.Services.AddDbContext<LedgerDb>(options => options.UseSqlServer(connection));
builder.Services.AddIdentity<IdentityUser, IdentityRole>(options =>
{
    options.User.RequireUniqueEmail = true;
    options.Password.RequiredLength = 12;
    options.Password.RequireNonAlphanumeric = false;
}).AddEntityFrameworkStores<LedgerDb>();
builder.Services.ConfigureApplicationCookie(options =>
{
    options.Cookie.Name = "HabitLedger.Session";
    options.Cookie.HttpOnly = true;
    options.Cookie.SameSite = SameSiteMode.Strict;
    options.Cookie.SecurePolicy = builder.Environment.IsDevelopment()
        ? CookieSecurePolicy.SameAsRequest : CookieSecurePolicy.Always;
    options.ExpireTimeSpan = TimeSpan.FromHours(8);
    options.Events.OnRedirectToLogin = context =>
    {
        context.Response.StatusCode = 401;
        return Task.CompletedTask;
    };
});
builder.Services.AddAuthorization();
builder.Services.AddRateLimiter(options=>{
    options.RejectionStatusCode=StatusCodes.Status429TooManyRequests;
    options.AddPolicy("routine-intake",context=>RateLimitPartition.GetFixedWindowLimiter(
        context.User.FindFirstValue(ClaimTypes.NameIdentifier)??"anonymous",
        _=>new FixedWindowRateLimiterOptions {
            Window=TimeSpan.FromMinutes(1), PermitLimit=6, QueueLimit=0
        }));
    options.OnRejected=async (context,token)=>await context.HttpContext.Response
        .WriteAsJsonAsync("Please wait a minute before suggesting more habits.",token);
});
builder.Services.AddScoped<HabitService>();
builder.Services.AddHttpClient("RoutineAI",client=>{
    client.Timeout=TimeSpan.FromSeconds(45);
    client.MaxResponseContentBufferSize=256*1024;
}).ConfigurePrimaryHttpMessageHandler(()=>new HttpClientHandler{AllowAutoRedirect=false});
var app = builder.Build();
if (app.Environment.IsDevelopment())
{
    using var scope = app.Services.CreateScope();
    await scope.ServiceProvider.GetRequiredService<LedgerDb>().Database.MigrateAsync();
}
app.Use(async (context, next) =>
{
    context.Response.Headers.CacheControl = "no-store";
    if (!HttpMethods.IsGet(context.Request.Method) && !HttpMethods.IsHead(context.Request.Method) &&
        context.Request.Headers["X-Ledger"] != "1")
    {
        context.Response.StatusCode = 403;
        return;
    }
    await next();
});
app.UseAuthentication();
app.UseAuthorization();
app.UseRateLimiter();
app.MapIntake();
app.MapAuth();
app.MapHabits();
app.MapLedger();
app.Run();

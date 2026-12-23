using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;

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
var app = builder.Build();
if (app.Environment.IsDevelopment())
{
    using var scope = app.Services.CreateScope();
    await scope.ServiceProvider.GetRequiredService<LedgerDb>().Database.EnsureCreatedAsync();
}
app.Use(async (context, next) =>
{
    context.Response.Headers.CacheControl = "no-store";
    if (HttpMethods.IsPost(context.Request.Method) &&
        context.Request.Headers["X-Ledger"] != "1")
    {
        context.Response.StatusCode = 403;
        return;
    }
    await next();
});
app.UseAuthentication();
app.UseAuthorization();
var auth = app.MapGroup("/api/auth");
auth.MapPost("/register", async (Credentials input, UserManager<IdentityUser> users) =>
{
    var email = input.Email?.Trim();
    if (string.IsNullOrWhiteSpace(email) || email.Length > 254 ||
        input.Password is not { Length: >= 12 and <= 128 })
        return Results.BadRequest();
    var result = await users.CreateAsync(new IdentityUser(email) { Email = email }, input.Password);
    return result.Succeeded ? Results.NoContent() : Results.BadRequest();
});
auth.MapPost("/login", async (Credentials input, SignInManager<IdentityUser> signIn) =>
{
    if (string.IsNullOrWhiteSpace(input.Email) || input.Password is not { Length: > 0 and <= 128 })
        return Results.Unauthorized();
    var result = await signIn.PasswordSignInAsync(input.Email.Trim(), input.Password,
        isPersistent: false, lockoutOnFailure: true);
    return result.Succeeded ? Results.NoContent() : Results.Unauthorized();
});
auth.MapGet("/me", (HttpContext context) => new { email = context.User.Identity!.Name })
    .RequireAuthorization();
auth.MapPost("/logout", async (SignInManager<IdentityUser> signIn) =>
{
    await signIn.SignOutAsync();
    return Results.NoContent();
}).RequireAuthorization();
app.Run();

record Credentials(string? Email, string? Password);
class LedgerDb(DbContextOptions<LedgerDb> options) : IdentityDbContext<IdentityUser>(options);

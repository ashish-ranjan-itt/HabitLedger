using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using System.Security.Claims;
using System.Text.Json;

internal static class AuthEndpoints
{
    internal record Progress(int Step, string State, Guid Revision, DateTimeOffset UpdatedAt);
    internal record Update(int Step, string State, Guid Revision);
    const string Provider = "HabitLedger";
    const string Tutorial = "Tutorial.v1";
    static IdentityUserToken<string> NewRecord(string owner) =>
        new() { UserId=owner, LoginProvider=Provider, Name=Tutorial };
    static Progress? Read(IdentityUserToken<string>? row) =>
        row?.Value is string json ? JsonSerializer.Deserialize<Progress>(json) : null;
    static ValueTask<IdentityUserToken<string>?> Find(LedgerDb db, ClaimsPrincipal user) =>
        db.UserTokens.FindAsync(user.FindFirstValue(ClaimTypes.NameIdentifier), Provider, Tutorial);

    public static void MapAuth(this IEndpointRouteBuilder app)
    {
        var auth = app.MapGroup("/api/auth");
        auth.MapPost("/register", async (Credentials input, UserManager<IdentityUser> users, LedgerDb db) =>
        {
            var email = input.Email?.Trim();
            if (string.IsNullOrWhiteSpace(email) || email.Length > 254 ||
                input.Password is not { Length: >= 12 and <= 128 })
                return Results.BadRequest();
            await using var tx=await db.Database.BeginTransactionAsync();
            var account=new IdentityUser(email) { Email = email };
            var result = await users.CreateAsync(account, input.Password);
            if(!result.Succeeded) return Results.BadRequest();
            var record=NewRecord(account.Id);
            record.Value=JsonSerializer.Serialize(new Progress(0,"active",Guid.NewGuid(),DateTimeOffset.UtcNow));
            db.UserTokens.Add(record);
            await db.SaveChangesAsync();
            await tx.CommitAsync();
            return Results.NoContent();
        });
        auth.MapPost("/login", async (Credentials input, SignInManager<IdentityUser> signIn) =>
        {
            if (string.IsNullOrWhiteSpace(input.Email) || input.Password is not { Length: > 0 and <= 128 })
                return Results.Unauthorized();
            var result = await signIn.PasswordSignInAsync(input.Email.Trim(), input.Password,
                isPersistent: false, lockoutOnFailure: true);
            return result.Succeeded ? Results.NoContent() : Results.Unauthorized();
        });
        auth.MapGet("/me", async (ClaimsPrincipal user, LedgerDb db) =>
            new { email = user.Identity!.Name, tutorial=Read(await Find(db,user)) })
            .RequireAuthorization();
        auth.MapPost("/tutorial", async Task<IResult> (Update input, ClaimsPrincipal user, LedgerDb db) =>
        {
            if(input.Step is <0 or >4 || input.State is not ("active" or "paused" or "skipped" or "completed")
                || input.State=="completed" && input.Step!=4) return Results.BadRequest();
            var owner=user.FindFirstValue(ClaimTypes.NameIdentifier)!;
            var row=await Find(db,user);
            var current=Read(row);
            if(input.Revision!=(current?.Revision??Guid.Empty)) return Results.Conflict();
            var progress=new Progress(input.Step,input.State,Guid.NewGuid(),DateTimeOffset.UtcNow);
            var value=JsonSerializer.Serialize(progress);
            if(row==null){
                row=NewRecord(owner);
                row.Value=value;
                db.UserTokens.Add(row);
                try { await db.SaveChangesAsync(); }
                catch(DbUpdateException){return Results.Conflict();}
            } else {
                var changed=await db.UserTokens.Where(t=>t.UserId==owner && t.LoginProvider==Provider &&
                    t.Name==Tutorial && t.Value==row.Value).ExecuteUpdateAsync(q=>q.SetProperty(t=>t.Value,value));
                if(changed!=1) return Results.Conflict();
            }
            return Results.Ok(progress);
        }).RequireAuthorization();
        auth.MapPost("/logout", async (SignInManager<IdentityUser> signIn) =>
        {
            await signIn.SignOutAsync();
            return Results.NoContent();
        }).RequireAuthorization();
    }
}

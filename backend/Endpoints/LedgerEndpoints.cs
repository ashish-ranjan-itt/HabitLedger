using HabitLedger.Models;
using Microsoft.EntityFrameworkCore;
using System.Security.Claims;
using System.Data;

internal record Budget(int Minutes, int Extra, AvailabilityKind Kind = AvailabilityKind.Normal);
internal record Entry(long ActivityId, decimal Total, Disposition Decision, int? First = null);
internal record LedgerAction(DateOnly Date, DateOnly Today, string Revision, string Action,
    Budget[]? Week = null, Budget? Special = null, Entry[]? Entries = null, long? Forgive = null,
    bool Preview = false, int Extension = 0);

internal static class LedgerEndpoints
{
    public static void MapLedger(this IEndpointRouteBuilder app)
    {
        var api = app.MapGroup("/api/ledger").RequireAuthorization();
        static string Owner(ClaimsPrincipal user) => user.FindFirstValue(ClaimTypes.NameIdentifier)!;
        api.MapGet("/", async (LedgerDb db, ClaimsPrincipal user) =>
            Results.Ok((await LedgerSession.Load(db, Owner(user))).Snapshot()));
        api.MapPost("/", async (LedgerDb db, ClaimsPrincipal user, LedgerAction input) =>
        {
            await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
            try
            {
                var session = await LedgerSession.Load(db, Owner(user));
                if (session.Revision() != input.Revision)
                    return Results.Conflict("Your ledger changed. Refresh before editing.");
                await session.Apply(input);
                await db.SaveChangesAsync();
                db.ChangeTracker.Clear();
                var result = (await LedgerSession.Load(db, Owner(user))).Snapshot();
                if (input.Preview) await tx.RollbackAsync();
                else await tx.CommitAsync();
                return Results.Ok(result);
            }
            catch (ArgumentException e) { return Results.BadRequest(e.Message); }
            catch (DbUpdateException) { return Results.Conflict("Update conflicted. Refresh and try again."); }
        });
    }
}

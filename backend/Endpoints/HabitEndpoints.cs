using System.Security.Claims;
using Microsoft.EntityFrameworkCore;

internal static class HabitEndpoints
{
    public static void MapHabits(this IEndpointRouteBuilder app)
    {
        var api = app.MapGroup("/api/habits").RequireAuthorization();
        static string Owner(ClaimsPrincipal user) => user.FindFirstValue(ClaimTypes.NameIdentifier)!;
        api.MapGet("/", async (ClaimsPrincipal user, HabitService service) =>
        {
            var habits = await service.Owned(Owner(user)).AsNoTracking().OrderByDescending(h => h.Id).ToListAsync();
            return Results.Ok(habits.Select(HabitService.View));
        });
        api.MapGet("/{id:long}", async (long id, ClaimsPrincipal user, HabitService service) =>
        {
            var habit = await service.Owned(Owner(user)).AsNoTracking().SingleOrDefaultAsync(h => h.Id == id);
            return habit == null ? Results.NotFound() : Results.Ok(HabitService.View(habit));
        });
        api.MapPost("/", (HabitInput input, ClaimsPrincipal user, HabitService service) =>
            service.Save(Owner(user), null, input));
        api.MapPut("/{id:long}", (long id, HabitInput input, ClaimsPrincipal user, HabitService service) =>
            service.Save(Owner(user), id, input));
        api.MapPatch("/{id:long}/status", (long id, StatusChange input, ClaimsPrincipal user, HabitService service) =>
            service.ChangeStatus(Owner(user), id, input));
    }
}

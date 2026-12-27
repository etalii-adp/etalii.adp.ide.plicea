namespace Wheels.Backend;

/// <summary>Tells a neighbour when a bike has to come back.</summary>
public sealed class ReturnReminder(IServiceScopeFactory scopes, INotifier notifier, TimeProvider clock) : BackgroundService
{
    private static readonly TimeSpan _pause = TimeSpan.FromMinutes(1);

    /// <summary>Looks once, with a store of its own that is given back afterwards.</summary>
    public async Task RemindAsync(CancellationToken cancellation)
    {
        await using var scope = scopes.CreateAsyncScope();
        var store = scope.ServiceProvider.GetRequiredService<IBikeStore>();
        var now = clock.GetUtcNow();
        foreach (var booking in await store.EndingAsync(now, now + _pause, cancellation))
        {
            await notifier.TellAsync(booking.Neighbour, "Time to bring the bike back", cancellation);
        }
    }

    protected override async Task ExecuteAsync(CancellationToken stopping)
    {
        using var timer = new PeriodicTimer(_pause, clock);
        while (await timer.WaitForNextTickAsync(stopping))
        {
            await RemindAsync(stopping);
        }
    }
}

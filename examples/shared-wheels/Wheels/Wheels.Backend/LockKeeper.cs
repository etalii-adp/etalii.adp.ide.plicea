namespace Wheels.Backend;

/// <summary>Opens a bike for the one who booked it, and for nobody else.</summary>
public sealed class LockKeeper(IBikeStore store, IBikeLock bikeLock, TimeProvider clock)
{
    private static readonly TimeSpan _early = TimeSpan.FromMinutes(10);

    /// <summary>Opens the lock, or answers why it stays closed.</summary>
    public async Task<string?> OpenAsync(string bikeId, string neighbour, CancellationToken cancellation)
    {
        var now = clock.GetUtcNow();
        var booking = await store.CurrentAsync(bikeId, now, cancellation) ?? await store.CurrentAsync(bikeId, now + _early, cancellation);
        if (booking is null)
        {
            return "Nobody booked this bike now";
        }
        if (!string.Equals(booking.Neighbour, neighbour, StringComparison.OrdinalIgnoreCase))
        {
            return "Somebody else booked this bike";
        }

        await bikeLock.OpenAsync(bikeId, cancellation);
        return null;
    }
}

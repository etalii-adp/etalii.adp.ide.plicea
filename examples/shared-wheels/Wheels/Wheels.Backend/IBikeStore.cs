using Wheels.Shared;

namespace Wheels.Backend;

/// <summary>Where the bikes and their bookings are kept.</summary>
public interface IBikeStore
{
    Task<IReadOnlyList<Bike>> BikesAsync(CancellationToken cancellation);

    Task<Booking?> CurrentAsync(string bikeId, DateTimeOffset at, CancellationToken cancellation);

    Task<IReadOnlyList<Booking>> EndingAsync(DateTimeOffset from, DateTimeOffset until, CancellationToken cancellation);

    /// <summary>Keeps a booking, unless the bike is taken: the check and the change are one step.</summary>
    Task<bool> TryAddAsync(Booking booking, CancellationToken cancellation);
}

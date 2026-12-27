using Wheels.Shared;

namespace Wheels.Backend;

/// <summary>Keeps the bookings for as long as the program runs.</summary>
public sealed class MemoryBikeStore : IBikeStore
{
    private readonly Lock _gate = new();
    private readonly List<Booking> _bookings = [];

    public Task<IReadOnlyList<Bike>> BikesAsync(CancellationToken cancellation) => Task.FromResult(StartingBikes.All);

    public Task<Booking?> CurrentAsync(string bikeId, DateTimeOffset at, CancellationToken cancellation)
    {
        lock (_gate)
        {
            return Task.FromResult(_bookings.FirstOrDefault(one => one.BikeId == bikeId && one.From <= at && at < one.Until));
        }
    }

    public Task<IReadOnlyList<Booking>> EndingAsync(DateTimeOffset from, DateTimeOffset until, CancellationToken cancellation)
    {
        lock (_gate)
        {
            return Task.FromResult<IReadOnlyList<Booking>>([.. _bookings.Where(one => one.Until > from && one.Until <= until)]);
        }
    }

    public Task<bool> TryAddAsync(Booking booking, CancellationToken cancellation)
    {
        lock (_gate)
        {
            if (_bookings.Any(one => one.BikeId == booking.BikeId && one.Overlaps(booking.From, booking.Until)))
            {
                return Task.FromResult(false);
            }
            _bookings.Add(booking);
            return Task.FromResult(true);
        }
    }
}

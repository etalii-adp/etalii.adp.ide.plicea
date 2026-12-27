using Wheels.Shared;

namespace Wheels.Frontend;

/// <summary>The bikes a page shows.</summary>
public interface IShelf
{
    Task<IReadOnlyList<Bike>> BikesAsync(CancellationToken cancellation);
}

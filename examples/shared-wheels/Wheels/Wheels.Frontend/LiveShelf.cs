using Wheels.Shared;

namespace Wheels.Frontend;

/// <summary>Asks for the bikes every time.</summary>
public sealed class LiveShelf(IWheels wheels) : IShelf
{
    public Task<IReadOnlyList<Bike>> BikesAsync(CancellationToken cancellation) => wheels.BikesAsync(cancellation);
}

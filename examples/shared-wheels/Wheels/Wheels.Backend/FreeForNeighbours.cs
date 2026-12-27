using Wheels.Shared;

namespace Wheels.Backend;

/// <summary>For a street that paid for its bikes together.</summary>
public sealed class FreeForNeighbours : IPricing
{
    public decimal For(Bike bike, TimeSpan duration) => 0m;
}

using Wheels.Shared;

namespace Wheels.Backend;

/// <summary>What a bike costs for a while.</summary>
public interface IPricing
{
    decimal For(Bike bike, TimeSpan duration);
}

using Wheels.Shared;

namespace Wheels.Backend;

/// <summary>Every hour that started counts.</summary>
public sealed class PricePerHour : IPricing
{
    public decimal For(Bike bike, TimeSpan duration) => bike.PricePerHour * (decimal)Math.Ceiling(duration.TotalHours);
}

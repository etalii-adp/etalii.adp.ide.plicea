namespace RepairCafe.Bookings;

/// <summary>A reason to say no to a booking.</summary>
public interface IBookingRule
{
    string? Refuses(Booking booking);
}

public sealed class NoGasAppliances : IBookingRule
{
    public string? Refuses(Booking booking) =>
        booking.Thing.Contains("gas", StringComparison.OrdinalIgnoreCase) ? "Nothing that runs on gas, please." : null;
}

public sealed class TwoThingsPerVisit(IRepairStore store) : IBookingRule
{
    public string? Refuses(Booking booking) =>
        store.On(booking.Day).Count(one => one.Visitor == booking.Visitor) >= 2 ? "Two things for each visit." : null;
}

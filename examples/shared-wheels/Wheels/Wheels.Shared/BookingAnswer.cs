namespace Wheels.Shared;

/// <summary>A booking, or the reason why there is none.</summary>
public sealed record BookingAnswer(Booking? Booking, string? Refused)
{
    public static BookingAnswer Yes(Booking booking) => new(booking, null);

    public static BookingAnswer No(string why) => new(null, why);
}

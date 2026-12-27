using Wheels.Shared;

namespace Wheels.Frontend;

/// <summary>Books a bike for a number of hours, starting now, and says how that went.</summary>
public sealed class BookingForm(IWheels wheels, INotices notices, TimeProvider clock)
{
    private static readonly TimeSpan _toTheBike = TimeSpan.FromMinutes(5);

    public async Task BookAsync(string bikeId, string neighbour, int hours, CancellationToken cancellation)
    {
        var from = clock.GetUtcNow() + _toTheBike;
        var answer = await wheels.BookAsync(new BookingRequest(bikeId, neighbour, from, from.AddHours(hours)), cancellation);
        notices.Say(answer.Booking is { } booking ? $"It is yours, for €{booking.Price:0.00}" : answer.Refused ?? "That did not work");
    }
}

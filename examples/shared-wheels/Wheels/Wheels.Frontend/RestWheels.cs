using System.Net;
using Wheels.Shared;

namespace Wheels.Frontend;

/// <summary>Asks the backend over REST.</summary>
public sealed class RestWheels(HttpClient http) : IWheels
{
    public async Task<IReadOnlyList<Bike>> BikesAsync(CancellationToken cancellation) =>
        await http.GetFromJsonAsync<Bike[]>("/bikes", cancellation) ?? [];

    public async Task<BookingAnswer> BookAsync(BookingRequest request, CancellationToken cancellation)
    {
        using var answer = await http.PostAsJsonAsync("/bookings", request, cancellation);
        if (answer.StatusCode == HttpStatusCode.Conflict)
        {
            return (await answer.Content.ReadFromJsonAsync<BookingAnswer>(cancellation))!;
        }
        answer.EnsureSuccessStatusCode();
        return BookingAnswer.Yes((await answer.Content.ReadFromJsonAsync<Booking>(cancellation))!);
    }
}

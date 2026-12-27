using Wheels.Shared;

namespace Wheels.Backend;

/// <summary>The backend for browsers: REST with JSON.</summary>
public static class WheelsRest
{
    public static void MapRest(this IEndpointRouteBuilder app)
    {
        app.MapGet("/bikes", BikesAsync);
        app.MapPost("/bookings", BookAsync);
    }

    private static async Task<IResult> BikesAsync(IWheels wheels, CancellationToken cancellation) =>
        Results.Ok(await wheels.BikesAsync(cancellation));

    private static async Task<IResult> BookAsync(BookingRequest request, IWheels wheels, CancellationToken cancellation)
    {
        var answer = await wheels.BookAsync(request, cancellation);
        return answer.Booking is { } booking
            ? Results.Created($"/bookings/{booking.Id}", booking)
            : Results.Conflict(new { answer.Refused });
    }
}

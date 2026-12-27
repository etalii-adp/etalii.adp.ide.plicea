using Ferry.Tickets;
using Ferry.Timetable;

namespace Ferry.Service;

/// <summary>What the website and the ticket machines ask.</summary>
public static class FerryRest
{
    public static void MapFerry(this WebApplication app)
    {
        app.MapGet("/sailings/{day}", (DateOnly day, ITimetable timetable) => timetable.On(day));
        app.MapGet("/departures/{harbour}", (string harbour, DepartureDesk desk, CancellationToken cancellation) =>
            desk.DecideAsync(DateOnly.FromDateTime(DateTime.Today), harbour, cancellation));
        app.MapPost("/tickets", async (TicketRequest asked, TicketDesk desk, CancellationToken cancellation) =>
            await desk.SellAsync(asked.Day, asked.Departure, asked.Passenger, cancellation) is { } ticket
                ? Results.Created($"/tickets/{ticket.Number}", ticket)
                : Results.Conflict());
    }
}

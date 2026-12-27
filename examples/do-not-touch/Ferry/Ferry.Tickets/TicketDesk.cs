using Ferry.Harbour;
using Ferry.Timetable;

namespace Ferry.Tickets;

/// <summary>Sells tickets, as long as there are seats.</summary>
public sealed class TicketDesk(ITicketStore store, IFares fares, ITimetable timetable, Fleet fleet, TicketNumbers numbers)
{
    public async Task<Ticket?> SellAsync(DateOnly day, TimeOnly departure, Passenger passenger, CancellationToken cancellation)
    {
        var sailing = timetable.On(day).FirstOrDefault(one => one.Departure == departure);
        if (sailing is null)
        {
            return null;
        }

        var sold = (await store.OnAsync(day, cancellation)).Count(one => one.Departure == departure && TakesSeat(one.Passenger));
        if (TakesSeat(passenger) && sold >= fleet.Find(sailing.Vessel).Seats)
        {
            return null;
        }

        var ticket = new Ticket(numbers.Next(day), day, departure, passenger, fares.PriceOf(passenger, day));
        await store.AddAsync(ticket, cancellation);
        return ticket;
    }

    private static bool TakesSeat(Passenger passenger) => passenger is not (Passenger.Bike or Passenger.Dog);
}

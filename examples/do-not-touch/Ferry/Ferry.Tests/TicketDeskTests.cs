using Ferry.Harbour;
using Ferry.Tickets;
using Ferry.Timetable;

namespace Ferry.Tests;

public sealed class TicketDeskTests
{
    private static readonly DateOnly _day = new(2026, 1, 12);
    private readonly TicketDesk _desk = new(new MemoryTicketStore(), new FareTable(), new PrintedTimetable(), new Fleet(), new TicketNumbers());

    [Fact]
    public async Task A_ticket_has_a_number_and_a_price()
    {
        var ticket = await _desk.SellAsync(_day, new(8, 10), Passenger.Adult, default);
        Assert.Equal(12.50m, ticket!.Price);
        Assert.NotEmpty(ticket.Number);
    }

    [Fact]
    public async Task There_is_no_ferry_at_three_in_the_morning() =>
        Assert.Null(await _desk.SellAsync(_day, new(3, 0), Passenger.Adult, default));

    [Fact]
    public async Task A_full_ferry_still_takes_a_dog()
    {
        for (var i = 0; i < 120; i++)
        {
            await _desk.SellAsync(_day, new(12, 15), Passenger.Adult, default);
        }

        Assert.Null(await _desk.SellAsync(_day, new(12, 15), Passenger.Adult, default));
        Assert.NotNull(await _desk.SellAsync(_day, new(12, 15), Passenger.Dog, default));
    }
}

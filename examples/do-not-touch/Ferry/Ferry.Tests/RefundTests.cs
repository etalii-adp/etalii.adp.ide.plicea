using Ferry.Tickets;
using Ferry.Timetable;

namespace Ferry.Tests;

public sealed class RefundTests
{
    [Fact]
    public async Task Whoever_could_not_sail_gets_the_money_back()
    {
        var day = new DateOnly(2026, 1, 12);
        var store = new MemoryTicketStore();
        await store.AddAsync(new("AB-0001", day, new(8, 10), Passenger.Adult, 12.50m), default);
        var sailing = new Sailing(new(8, 10), "Gull Island", "North Harbour", "Marigold");
        var back = await new RefundDesk(store).RefundAsync(day, [new(sailing, false, "Not enough water.")], default);
        Assert.Equal(12.50m, Assert.Single(back).Amount);
    }
}

using Ferry.Timetable;

namespace Ferry.Tickets;

/// <summary>In summer everybody pays a little more, except who lives here.</summary>
public sealed class SummerFares(FareTable table) : IFares
{
    private const decimal Extra = 1.20m;

    public decimal PriceOf(Passenger passenger, DateOnly day)
    {
        var price = table.PriceOf(passenger, day);
        return Seasons.Of(day) == Season.Summer && passenger != Passenger.Islander ? decimal.Round(price * Extra, 2) : price;
    }
}

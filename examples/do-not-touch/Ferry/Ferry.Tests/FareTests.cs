using Ferry.Tickets;

namespace Ferry.Tests;

public sealed class FareTests
{
    private static readonly DateOnly _winter = new(2026, 1, 12);
    private static readonly DateOnly _summer = new(2026, 7, 12);
    private readonly SummerFares _fares = new(new FareTable());

    [Fact]
    public void A_dog_travels_free() => Assert.Equal(0m, _fares.PriceOf(Passenger.Dog, _summer));

    [Fact]
    public void An_islander_pays_the_same_all_year() =>
        Assert.Equal(_fares.PriceOf(Passenger.Islander, _winter), _fares.PriceOf(Passenger.Islander, _summer));

    [Fact]
    public void An_adult_pays_more_in_summer() => Assert.Equal(15.00m, _fares.PriceOf(Passenger.Adult, _summer));
}

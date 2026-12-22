using Atlas.Grid.Losses;

namespace Atlas.Grid.Tests.Losses;

public class LineLossesTests
{
    [Theory]
    [InlineData(10, 1, 100)]
    [InlineData(100, 0.5, 5000)]
    [InlineData(0, 2, 0)]
    public void Watts_are_the_square_of_the_current_times_the_resistance(double amps, double ohms, double watts)
    {
        Assert.Equal(watts, LineLosses.Watts(amps, ohms), precision: 6);
    }

    [Fact]
    public void Three_phases_lose_three_times_one()
    {
        Assert.Equal(3 * LineLosses.Watts(120, 0.4), LineLosses.ThreePhaseWatts(120, 0.4), precision: 6);
    }

    [Fact]
    public void A_negative_resistance_is_refused()
    {
        Assert.Throws<ArgumentOutOfRangeException>(() => LineLosses.Watts(10, -1));
    }
}

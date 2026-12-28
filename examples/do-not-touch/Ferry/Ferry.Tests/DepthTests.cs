using Ferry.Harbour;

namespace Ferry.Tests;

/// <summary>What the depth check has to say, in each harbour.</summary>
public sealed class DepthTests
{
    private static readonly Vessel _marigold = new Fleet().Find("Marigold");

    /// <summary>The night of 14 November 2019: the float said 85 centimetres.</summary>
    [Fact]
    public async Task The_Marigold_stays_in_North_Harbour_when_the_float_says_85() =>
        Assert.False(await Check(new FloatGauge(new FixedLine(85))).MayLeaveAsync(_marigold, "North Harbour", default));

    /// <summary>The ticket about the 8:10: the water was 550 centimetres below the radar.</summary>
    [Fact]
    public async Task The_8_10_leaves_Gull_Island_when_the_radar_says_550() =>
        Assert.True(await Check(new RadarGauge(new FixedLine(550))).MayLeaveAsync(_marigold, "Gull Island", default));

    private static DepthCheck Check(IDepthGauge gauge) => new(gauge, new ChartedHarbours());
}

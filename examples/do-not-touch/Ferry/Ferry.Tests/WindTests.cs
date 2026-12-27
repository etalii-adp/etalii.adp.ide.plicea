using Ferry.Harbour;

namespace Ferry.Tests;

public sealed class WindTests
{
    [Fact]
    public async Task At_forty_knots_she_still_leaves() => Assert.True(await MayLeaveAsync(40));

    [Fact]
    public async Task Above_forty_knots_nobody_leaves() => Assert.False(await MayLeaveAsync(41));

    private static Task<bool> MayLeaveAsync(int knots) =>
        new WindLimit(new BuoyWind(new FixedLine(knots))).MayLeaveAsync("North Harbour", default);
}

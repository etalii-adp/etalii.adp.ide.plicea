using Wheels.Shared;
using Xunit;

namespace Wheels.Backend.Tests;

public sealed class PricingTests
{
    private static readonly Bike _bike = new("big-blue", "Big Blue", "Mill Street", 2.50m);

    [Theory]
    [InlineData(60, 2.50)]
    [InlineData(61, 5.00)]
    [InlineData(180, 7.50)]
    public void Every_hour_that_started_counts(int minutes, double price) =>
        Assert.Equal((decimal)price, new PricePerHour().For(_bike, TimeSpan.FromMinutes(minutes)));

    [Fact]
    public void A_street_that_paid_together_pays_nothing() =>
        Assert.Equal(0m, new FreeForNeighbours().For(_bike, TimeSpan.FromHours(5)));
}

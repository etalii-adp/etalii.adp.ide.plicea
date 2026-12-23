using Atlas.Grid.Network;
using Atlas.Grid.Planning;

namespace Atlas.Grid.Tests.Planning;

public class UpgradePlannerTests
{
    [Fact]
    public void The_plan_is_for_the_first_year_the_weakest_segment_is_overloaded()
    {
        var feeders = new InMemoryFeederRepository();
        feeders.Add(new Feeder("Harbour feeder").Add(new Segment("Warehouses to charging hub", 0.5, 0.320, 240)));
        var plan = new UpgradePlanner(feeders).PlanFor("harbour feeder", new GrowthForecast(2026, 200, 0.05), 2026, 2040);
        Assert.Equal(2030, plan?.Year);
        Assert.Equal("Warehouses to charging hub", plan?.Segment);
    }

    [Fact]
    public void A_feeder_nobody_knows_has_no_plan()
    {
        Assert.Null(new UpgradePlanner(new InMemoryFeederRepository()).PlanFor("Nowhere", new GrowthForecast(2026, 200, 0.05), 2026, 2040));
    }
}

using Atlas.Grid.Network;

namespace Atlas.Grid.Tests.Network;

public class FeederTests
{
    private static Feeder Harbour() =>
        new Feeder("Harbour feeder")
            .Add(new Segment("Substation to quay", 1.2, 0.125, 400))
            .Add(new Segment("Quay to warehouses", 0.8, 0.206, 300))
            .Add(new Segment("Warehouses to charging hub", 0.5, 0.320, 240));

    [Fact]
    public void The_resistance_of_a_feeder_is_that_of_its_segments_together()
    {
        Assert.Equal(0.15 + 0.1648 + 0.16, Harbour().Resistance, precision: 6);
        Assert.Equal(2.5, Harbour().LengthKm, precision: 6);
    }

    [Fact]
    public void The_weakest_segment_limits_the_headroom()
    {
        var feeder = Harbour();
        Assert.Equal("Warehouses to charging hub", feeder.Weakest?.Name);
        Assert.Equal(60, feeder.Headroom(180), precision: 6);
        Assert.False(feeder.IsOverloaded(240));
        Assert.True(feeder.IsOverloaded(241));
    }

    [Fact]
    public void Losses_grow_with_the_square_of_the_current()
    {
        var feeder = Harbour();
        Assert.Equal(4 * feeder.LossWatts(100), feeder.LossWatts(200), precision: 6);
    }

    [Fact]
    public void An_empty_feeder_has_no_resistance_and_no_headroom()
    {
        var feeder = new Feeder("New feeder");
        Assert.Equal(0, feeder.Resistance);
        Assert.Equal(0, feeder.Headroom(10));
        Assert.Null(feeder.Weakest);
    }
}

using Atlas.Grid.Losses;
using Atlas.Grid.Network;

namespace Atlas.Grid.Tests.Losses;

public class TemperatureLossModelTests
{
    private static readonly Segment _quay = new("Substation to quay", 1.2, 0.125, 400) { Material = ConductorMaterial.Copper };

    [Fact]
    public void At_twenty_degrees_nothing_is_corrected()
    {
        var model = new TemperatureLossModel(new ResistiveLossModel(), 20);
        Assert.Equal(LineLosses.ThreePhaseWatts(100, 0.15), model.LossWatts(_quay, 100), precision: 6);
    }

    [Fact]
    public void A_warm_conductor_loses_more()
    {
        var plain = new ResistiveLossModel();
        var warm = new TemperatureLossModel(plain, 60);
        Assert.Equal(plain.LossWatts(_quay, 100) * 1.1572, warm.LossWatts(_quay, 100), precision: 6);
    }
}

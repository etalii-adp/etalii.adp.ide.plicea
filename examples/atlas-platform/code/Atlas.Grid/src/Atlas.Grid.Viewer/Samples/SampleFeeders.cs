using Atlas.Grid.Network;

namespace Atlas.Grid.Viewer.Samples;

/// <summary>The feeders the viewer offers: two feeders of the Atlas grid.</summary>
internal static class SampleFeeders
{
    public static IReadOnlyList<Feeder> All() =>
    [
        new Feeder("Harbour feeder")
            .Add(new Segment("Substation to quay", 1.2, 0.125, 400))
            .Add(new Segment("Quay to warehouses", 0.8, 0.206, 300))
            .Add(new Segment("Warehouses to charging hub", 0.5, 0.320, 240)),
        new Feeder("Old town feeder")
            .Add(new Segment("Substation to market", 0.9, 0.164, 350))
            .Add(new Segment("Market to cathedral", 0.6, 0.253, 280))
            .Add(new Segment("Cathedral to river", 0.4, 0.387, 200)),
    ];
}

using Atlas.Grid.Network;

namespace Atlas.Grid.Desktop.Samples;

/// <summary>The feeder the calculator opens with: the harbour feeder of the Atlas grid.</summary>
internal static class SampleFeeders
{
    public static Feeder Harbour() =>
        new Feeder("Harbour feeder")
            .Add(new Segment("Substation to quay", 1.2, 0.125, 400))
            .Add(new Segment("Quay to warehouses", 0.8, 0.206, 300))
            .Add(new Segment("Warehouses to charging hub", 0.5, 0.320, 240));
}

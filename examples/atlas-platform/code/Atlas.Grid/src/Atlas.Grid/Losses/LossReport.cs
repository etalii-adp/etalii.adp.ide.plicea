using Atlas.Grid.Network;

namespace Atlas.Grid.Losses;

/// <summary>What a segment loses.</summary>
public readonly record struct SegmentLoss(string Segment, double Watts);

/// <summary>What a feeder loses at a current, segment by segment.</summary>
public sealed record LossReport(string Feeder, double Amps, IReadOnlyList<SegmentLoss> Losses)
{
    public double TotalWatts => Losses.Sum(loss => loss.Watts);

    /// <summary>Works a report out with the model that is given.</summary>
    public static LossReport Of(Feeder feeder, double amps, ILossModel model)
    {
        ArgumentNullException.ThrowIfNull(feeder);
        ArgumentNullException.ThrowIfNull(model);
        return new LossReport(
            feeder.Name,
            amps,
            [.. feeder.Segments.Select(segment => new SegmentLoss(segment.Name, model.LossWatts(segment, amps)))]);
    }
}

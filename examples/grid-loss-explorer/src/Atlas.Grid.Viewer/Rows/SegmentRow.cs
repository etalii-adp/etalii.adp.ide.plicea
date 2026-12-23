using Atlas.Grid.Losses;
using Atlas.Grid.Network;

namespace Atlas.Grid.Viewer.Rows;

/// <summary>A row of the grid of segments: a segment and what a current does in it.</summary>
public sealed record SegmentRow(string Name, double LengthKm, double Ohms, double RatedAmps, double LossWatts, double HeadroomAmps)
{
    public static SegmentRow Of(Segment segment, double amps) =>
        new(
            segment.Name,
            segment.LengthKm,
            segment.Resistance,
            segment.RatedAmps,
            LineLosses.ThreePhaseWatts(amps, segment.Resistance),
            segment.RatedAmps - amps);
}

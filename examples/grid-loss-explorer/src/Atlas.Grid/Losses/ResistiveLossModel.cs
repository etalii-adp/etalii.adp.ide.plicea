using Atlas.Grid.Network;

namespace Atlas.Grid.Losses;

/// <summary>The losses of a conductor at 20 °C: its resistance alone.</summary>
public sealed class ResistiveLossModel : ILossModel
{
    public double LossWatts(Segment segment, double amps)
    {
        ArgumentNullException.ThrowIfNull(segment);
        return LineLosses.ThreePhaseWatts(amps, segment.Resistance);
    }
}

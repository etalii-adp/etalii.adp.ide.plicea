using Atlas.Grid.Network;

namespace Atlas.Grid.Losses;

/// <summary>A way to work out what a current loses in a segment.</summary>
public interface ILossModel
{
    /// <summary>The loss of a balanced current in a segment, in watts.</summary>
    double LossWatts(Segment segment, double amps);
}

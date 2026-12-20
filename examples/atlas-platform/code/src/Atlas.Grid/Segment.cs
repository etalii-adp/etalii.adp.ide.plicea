namespace Atlas.Grid;

/// <summary>A stretch of cable of a feeder: how long it is, how much it resists per kilometre, and the current it is rated for.</summary>
public sealed record Segment(string Name, double LengthKm, double OhmsPerKm, double RatedAmps)
{
    /// <summary>The resistance of the whole stretch, in ohms.</summary>
    public double Resistance => LengthKm * OhmsPerKm;
}

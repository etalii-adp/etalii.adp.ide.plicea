namespace Atlas.Grid.Network;

/// <summary>A stretch of cable of a feeder: how long it is, how much it resists per kilometre, and the current it is rated for.</summary>
public sealed record Segment(string Name, double LengthKm, double OhmsPerKm, double RatedAmps) : IGridElement
{
    /// <summary>What the conductor is made of, which says how its resistance grows as it warms up.</summary>
    public ConductorMaterial Material { get; init; } = ConductorMaterial.Aluminium;

    /// <summary>The resistance of the whole stretch, in ohms.</summary>
    public double Resistance => LengthKm * OhmsPerKm;
}

namespace Atlas.Grid.Losses;

/// <summary>What a current loses as heat in a conductor: I²R.</summary>
public static class LineLosses
{
    /// <summary>The loss in watts of a current through a resistance, in one phase.</summary>
    public static double Watts(double amps, double ohms)
    {
        ArgumentOutOfRangeException.ThrowIfNegative(ohms);
        return amps * amps * ohms;
    }

    /// <summary>The loss in watts of a balanced current through three phases of the same resistance.</summary>
    public static double ThreePhaseWatts(double amps, double ohms) => 3 * Watts(amps, ohms);
}

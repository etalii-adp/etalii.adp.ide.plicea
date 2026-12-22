using Atlas.Grid.Network;

namespace Atlas.Grid.Losses;

/// <summary>The losses of another model, corrected for how warm the conductor is.</summary>
public sealed class TemperatureLossModel(ILossModel inner, double celsius) : ILossModel
{
    private const double _reference = 20;

    public double LossWatts(Segment segment, double amps)
    {
        ArgumentNullException.ThrowIfNull(segment);
        return inner.LossWatts(segment, amps) * (1 + CoefficientOf(segment.Material) * (celsius - _reference));
    }

    /// <summary>How much of its resistance a material gains with every degree.</summary>
    private static double CoefficientOf(ConductorMaterial material) => material switch
    {
        ConductorMaterial.Copper => 0.00393,
        ConductorMaterial.Aluminium => 0.00403,
        _ => throw new ArgumentOutOfRangeException(nameof(material)),
    };
}

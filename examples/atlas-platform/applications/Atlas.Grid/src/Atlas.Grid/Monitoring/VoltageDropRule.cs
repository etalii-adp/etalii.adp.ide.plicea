using Atlas.Grid.Network;

namespace Atlas.Grid.Monitoring;

/// <summary>Warns where the last customer of a feeder gets too little voltage.</summary>
public sealed class VoltageDropRule(double mostPercent) : AlertRule
{
    /// <summary>The part of the voltage a current loses along the feeder, in percent.</summary>
    public static double DropPercent(Feeder feeder, double amps)
    {
        ArgumentNullException.ThrowIfNull(feeder);
        return 100 * Math.Sqrt(3) * amps * feeder.Resistance / (double)feeder.Voltage;
    }

    protected override AlertSeverity? SeverityOf(Feeder feeder, double amps) =>
        DropPercent(feeder, amps) > mostPercent ? AlertSeverity.Warning : null;

    protected override string Describe(Feeder feeder, double amps) =>
        FormattableString.Invariant($"The voltage drops {DropPercent(feeder, amps):0.0} % along the feeder.");
}

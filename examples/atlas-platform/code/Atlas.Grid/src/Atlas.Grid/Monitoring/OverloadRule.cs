using Atlas.Grid.Network;

namespace Atlas.Grid.Monitoring;

/// <summary>Warns before the weakest segment is overloaded, and is critical once it is.</summary>
public sealed class OverloadRule(double marginAmps) : AlertRule
{
    protected override AlertSeverity? SeverityOf(Feeder feeder, double amps) => feeder.Headroom(amps) switch
    {
        < 0 => AlertSeverity.Critical,
        var headroom when headroom < marginAmps => AlertSeverity.Warning,
        _ => null,
    };

    protected override string Describe(Feeder feeder, double amps) =>
        FormattableString.Invariant($"{feeder.Weakest?.Name} has {feeder.Headroom(amps):0} A to spare at {amps:0} A.");
}

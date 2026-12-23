using Atlas.Grid.Network;

namespace Atlas.Grid.Monitoring;

/// <summary>A rule that a current through a feeder is held to.</summary>
public abstract class AlertRule
{
    /// <summary>The alert of a feeder that breaks the rule at a current, or nothing.</summary>
    public Alert? Check(Feeder feeder, double amps)
    {
        ArgumentNullException.ThrowIfNull(feeder);
        return SeverityOf(feeder, amps) is { } severity ? new Alert(feeder.Name, severity, Describe(feeder, amps)) : null;
    }

    /// <summary>How severely the rule is broken, or nothing where it is not.</summary>
    protected abstract AlertSeverity? SeverityOf(Feeder feeder, double amps);

    protected abstract string Describe(Feeder feeder, double amps);
}

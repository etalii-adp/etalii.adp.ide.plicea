using Atlas.Grid.Network;

namespace Atlas.Grid.Viewer.Verdicts;

/// <summary>How a feeder is at a current; each is the name of a brush of the window.</summary>
public enum FeederHealth
{
    Healthy,
    Overloaded,
}

/// <summary>What the viewer says of a feeder at a current.</summary>
public sealed record FeederVerdict(FeederHealth Health, string Text)
{
    public static FeederVerdict Of(Feeder feeder, double amps) =>
        feeder.IsOverloaded(amps)
            ? new(FeederHealth.Overloaded, $"Overloaded: {feeder.Weakest?.Name} is rated for {feeder.Weakest?.RatedAmps:0} A")
            : new(FeederHealth.Healthy, $"Within rating: {feeder.Headroom(amps):0} A to spare");
}

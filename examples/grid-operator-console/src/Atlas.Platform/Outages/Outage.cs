namespace Atlas.Platform.Outages;

/// <summary>An interruption of the power on a feeder, as the outage service of the platform reports it.</summary>
public sealed record Outage(
    string Id,
    string Feeder,
    string Region,
    DateTimeOffset Began,
    DateTimeOffset Ended,
    int Customers,
    OutageCause Cause)
{
    public TimeSpan Duration => Ended - Began;

    /// <summary>What the outage cost: its customers times the minutes they were without power.</summary>
    public double CustomerMinutes => Customers * Duration.TotalMinutes;
}

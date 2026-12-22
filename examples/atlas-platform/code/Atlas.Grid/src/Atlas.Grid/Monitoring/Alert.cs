namespace Atlas.Grid.Monitoring;

/// <summary>Something about a feeder that somebody has to know.</summary>
public sealed record Alert(string Feeder, AlertSeverity Severity, string Message);

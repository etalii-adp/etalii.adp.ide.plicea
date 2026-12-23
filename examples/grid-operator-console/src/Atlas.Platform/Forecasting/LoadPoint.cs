namespace Atlas.Platform.Forecasting;

/// <summary>The load of the grid that was measured in one hour.</summary>
public sealed record LoadPoint(DateTimeOffset At, double Megawatts);

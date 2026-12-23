namespace Atlas.Platform.Forecasting;

/// <summary>The load that is expected in one hour, and how far it may be off to either side.</summary>
public sealed record ForecastPoint(DateTimeOffset At, double Megawatts, double Margin);

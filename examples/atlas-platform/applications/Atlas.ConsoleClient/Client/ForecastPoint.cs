namespace Atlas.ConsoleClient.Client;

// One hour of the load forecast, with the margin the model gives it.
public sealed record ForecastPoint(DateTimeOffset At, decimal LoadMw, decimal MarginMw);

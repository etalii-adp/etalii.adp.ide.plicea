namespace Atlas.Platform.Forecasting;

/// <summary>
/// Forecasts the load of the hours ahead from the same hour of the days before: the days that are nearer weigh more, and
/// the margin is how much those days differ.
/// </summary>
public sealed class LoadForecast(IReadOnlyList<LoadPoint> history)
{
    /// <summary>What a day weighs of the day after it.</summary>
    private const double Fading = 0.7;

    public IReadOnlyList<ForecastPoint> For(int hours)
    {
        ArgumentOutOfRangeException.ThrowIfNegativeOrZero(hours);
        if (history.Count == 0)
        {
            return [];
        }

        var last = history.Max(point => point.At);
        return [.. Enumerable.Range(1, hours).Select(ahead => PointAt(last.AddHours(ahead)))];
    }

    private ForecastPoint PointAt(DateTimeOffset at)
    {
        var weights = 0.0;
        var sum = 0.0;
        var squares = 0.0;
        foreach (var point in history.Where(point => point.At.Hour == at.Hour))
        {
            var weight = Math.Pow(Fading, (at - point.At).TotalDays);
            weights += weight;
            sum += weight * point.Megawatts;
            squares += weight * point.Megawatts * point.Megawatts;
        }

        if (weights <= 0)
        {
            return new ForecastPoint(at, history.Average(point => point.Megawatts), 0);
        }

        var mean = sum / weights;
        return new ForecastPoint(at, mean, Math.Sqrt(Math.Max(0, squares / weights - mean * mean)));
    }
}

namespace Atlas.Platform.Forecasting;

/// <summary>The load of the Atlas grid in the last week of November 2026, hour by hour.</summary>
public static class SampleLoad
{
    private static readonly DateTimeOffset _start = new(2026, 11, 24, 0, 0, 0, TimeSpan.Zero);

    /// <summary>The load of a working day in megawatts, from midnight.</summary>
    private static readonly double[] _day =
    [
        31, 29, 28, 28, 29, 33, 42, 54, 58, 56, 54, 53, 54, 53, 52, 54, 60, 71, 76, 73, 66, 57, 46, 37,
    ];

    /// <summary>What each day of the week was of a working day; the last two are the weekend.</summary>
    private static readonly double[] _week = [1.00, 1.03, 0.98, 1.01, 0.97, 0.88, 0.85];

    public static IReadOnlyList<LoadPoint> Week { get; } =
    [
        .. from day in Enumerable.Range(0, _week.Length)
           from hour in Enumerable.Range(0, _day.Length)
           select new LoadPoint(_start.AddDays(day).AddHours(hour), _day[hour] * _week[day]),
    ];
}

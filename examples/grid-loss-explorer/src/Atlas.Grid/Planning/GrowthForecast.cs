namespace Atlas.Grid.Planning;

/// <summary>A load that grows by the same share every year, and is highest in winter.</summary>
public sealed class GrowthForecast(int baseYear, double baseAmps, double yearlyGrowth) : ILoadForecast
{
    public double PeakAmps(int year, Season season) =>
        baseAmps * Math.Pow(1 + yearlyGrowth, year - baseYear) * ShareOf(season);

    /// <summary>The part of the winter's peak a season reaches.</summary>
    private static double ShareOf(Season season) => season switch
    {
        Season.Winter => 1.0,
        Season.Spring or Season.Autumn => 0.8,
        Season.Summer => 0.65,
        _ => throw new ArgumentOutOfRangeException(nameof(season)),
    };
}

using Atlas.Grid.Network;

namespace Atlas.Grid.Planning;

/// <summary>Finds when the feeders of the grid have to be made heavier.</summary>
public sealed class UpgradePlanner(IFeederRepository feeders)
{
    /// <summary>The plan of a feeder, or nothing where it is heavy enough through the last year.</summary>
    public UpgradePlan? PlanFor(string feederName, ILoadForecast forecast, int fromYear, int throughYear)
    {
        ArgumentNullException.ThrowIfNull(forecast);
        if (feeders.Find(feederName) is not { Weakest: { } weakest } feeder)
        {
            return null;
        }
        for (var year = fromYear; year <= throughYear; year++)
        {
            var peak = Enum.GetValues<Season>().Max(season => forecast.PeakAmps(year, season));
            if (feeder.IsOverloaded(peak))
            {
                return new UpgradePlan(feeder.Name, weakest.Name, year, peak);
            }
        }
        return null;
    }
}

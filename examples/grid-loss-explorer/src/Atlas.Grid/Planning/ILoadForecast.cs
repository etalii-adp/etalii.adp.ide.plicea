namespace Atlas.Grid.Planning;

/// <summary>What current a feeder will carry at its busiest hour.</summary>
public interface ILoadForecast
{
    double PeakAmps(int year, Season season);
}

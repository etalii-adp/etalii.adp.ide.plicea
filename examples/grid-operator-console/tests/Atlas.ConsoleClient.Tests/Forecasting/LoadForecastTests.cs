using Atlas.Platform.Forecasting;

namespace Atlas.ConsoleClient.Tests.Forecasting;

public class LoadForecastTests
{
    private static readonly DateTimeOffset _noon = new(2026, 11, 28, 12, 0, 0, TimeSpan.Zero);

    [Fact]
    public void The_forecast_begins_an_hour_after_the_last_reading()
    {
        var points = new LoadForecast(SampleLoad.Week).For(3);
        Assert.Equal([0, 1, 2], points.Select(point => point.At.Hour));
        Assert.Equal(new DateTimeOffset(2026, 12, 1, 0, 0, 0, TimeSpan.Zero), points[0].At);
    }

    [Fact]
    public void A_load_that_never_changes_is_forecast_without_a_margin()
    {
        LoadPoint[] history = [new(_noon.AddDays(-1), 50), new(_noon, 50)];
        var point = new LoadForecast(history).For(24)[^1];
        Assert.Equal(50, point.Megawatts, 6);
        Assert.Equal(0, point.Margin, 3);
    }

    [Fact]
    public void The_nearer_day_weighs_more()
    {
        LoadPoint[] history = [new(_noon.AddDays(-1), 40), new(_noon, 60)];
        Assert.InRange(new LoadForecast(history).For(24)[^1].Megawatts, 50.1, 59.9);
    }

    [Fact]
    public void Without_a_history_there_is_no_forecast()
    {
        Assert.Empty(new LoadForecast([]).For(24));
    }
}

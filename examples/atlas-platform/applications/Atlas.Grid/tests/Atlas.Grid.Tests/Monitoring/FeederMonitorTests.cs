using Atlas.Grid.Metering;
using Atlas.Grid.Monitoring;
using Atlas.Grid.Network;

namespace Atlas.Grid.Tests.Monitoring;

public class FeederMonitorTests
{
    private static readonly DateTimeOffset _noon = new(2026, 1, 15, 12, 0, 0, TimeSpan.Zero);

    [Theory]
    [InlineData(200, null)]
    [InlineData(230, AlertSeverity.Warning)]
    [InlineData(260, AlertSeverity.Critical)]
    public void A_reading_near_the_rating_raises_an_alert(double amps, AlertSeverity? severity)
    {
        var sink = new AlertList();
        var meter = new SmartMeter("harbour-1");
        using var monitor = new FeederMonitor(Harbour(), meter, [new OverloadRule(marginAmps: 20)], sink);
        meter.Take(_noon, amps);
        Assert.Equal(severity, sink.Alerts.SingleOrDefault()?.Severity);
    }

    [Fact]
    public void A_missing_reading_raises_nothing()
    {
        var sink = new AlertList();
        var meter = new SmartMeter("harbour-1");
        using var monitor = new FeederMonitor(Harbour(), meter, [new OverloadRule(marginAmps: 20)], sink);
        meter.Take(_noon, 900, ReadingQuality.Missing);
        Assert.Empty(sink.Alerts);
    }

    private static Feeder Harbour() => new Feeder("Harbour feeder").Add(new Segment("Warehouses to charging hub", 0.5, 0.320, 240));

    /// <summary>A sink that keeps what was raised.</summary>
    private sealed class AlertList : IAlertSink
    {
        public List<Alert> Alerts { get; } = [];

        public void Raise(Alert alert) => Alerts.Add(alert);
    }
}

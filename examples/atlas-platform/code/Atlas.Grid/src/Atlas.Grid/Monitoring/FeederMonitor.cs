using Atlas.Grid.Metering;
using Atlas.Grid.Network;

namespace Atlas.Grid.Monitoring;

/// <summary>Holds every reading of a feeder's meter to the rules, and raises an alert for each that is broken.</summary>
public sealed class FeederMonitor : IDisposable
{
    private readonly Feeder _feeder;
    private readonly IMeter _meter;
    private readonly IReadOnlyList<AlertRule> _rules;
    private readonly IAlertSink _sink;

    public FeederMonitor(Feeder feeder, IMeter meter, IReadOnlyList<AlertRule> rules, IAlertSink sink)
    {
        _feeder = feeder;
        _meter = meter;
        _rules = rules;
        _sink = sink;
        _meter.Taken += OnTaken;
    }

    public void Dispose() => _meter.Taken -= OnTaken;

    private void OnTaken(IMeter meter, Reading reading)
    {
        if (reading.Quality == ReadingQuality.Missing)
        {
            return;
        }
        foreach (var rule in _rules)
        {
            if (rule.Check(_feeder, reading.Amps) is { } alert)
            {
                _sink.Raise(alert);
            }
        }
    }
}

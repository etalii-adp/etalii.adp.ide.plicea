namespace Atlas.Platform.Outages;

/// <summary>The outages of the Atlas grid in November 2026, for when no service runs.</summary>
public sealed class SampleOutageSource : IOutageSource
{
    private static readonly IReadOnlyList<Outage> _outages =
    [
        new("OUT-2026-1101", "Lage Weide 4", "Utrecht West", At(3, 6, 12), At(3, 7, 40), 1240, OutageCause.Equipment),
        new("OUT-2026-1102", "Overvecht 2", "Utrecht North", At(9, 14, 5), At(9, 14, 47), 380, OutageCause.Excavation),
        new("OUT-2026-1103", "Lage Weide 4", "Utrecht West", At(17, 21, 30), At(18, 1, 15), 960, OutageCause.Weather),
        new("OUT-2026-1104", "Rijnsweerd 1", "Utrecht East", At(24, 9, 0), At(24, 11, 0), 150, OutageCause.Planned),
    ];

    public Task<IReadOnlyList<Outage>> GetOutagesAsync(CancellationToken cancellationToken) => Task.FromResult(_outages);

    private static DateTimeOffset At(int day, int hour, int minute) => new(2026, 11, day, hour, minute, 0, TimeSpan.Zero);
}

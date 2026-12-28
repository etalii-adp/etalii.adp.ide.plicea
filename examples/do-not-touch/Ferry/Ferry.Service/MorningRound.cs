using Ferry.Tickets;
using Ferry.Timetable;

namespace Ferry.Service;

/// <summary>Looks every quarter of an hour whether the next sailings go, and gives money back for those that do not.</summary>
public sealed class MorningRound(DepartureDesk departures, RefundDesk refunds, IConfiguration settings, ILogger<MorningRound> log) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stopping)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromMinutes(15));
        while (await timer.WaitForNextTickAsync(stopping))
        {
            var today = DateOnly.FromDateTime(DateTime.Today);
            var decisions = await departures.DecideAsync(today, settings["Harbour"] ?? "North Harbour", stopping);
            var back = await refunds.RefundAsync(today, decisions, stopping);
            log.LogInformation("{Cancelled} cancelled, {Refunds} refunds", decisions.Count(one => !one.Goes), back.Count);
        }
    }
}

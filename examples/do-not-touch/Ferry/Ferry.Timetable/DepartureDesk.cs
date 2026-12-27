using Ferry.Harbour;

namespace Ferry.Timetable;

/// <summary>Decides for every sailing whether it goes.</summary>
public sealed class DepartureDesk(ITimetable timetable, DepthCheck depth, WindLimit wind, Fleet fleet, INotices notices)
{
    public async Task<IReadOnlyList<Decision>> DecideAsync(DateOnly day, string harbour, CancellationToken cancellation)
    {
        var decisions = new List<Decision>();
        foreach (var sailing in timetable.On(day).Where(one => one.From == harbour))
        {
            var decision = await DecideAsync(sailing, cancellation);
            decisions.Add(decision);
            if (!decision.Goes)
            {
                await notices.TellAsync($"The {sailing.Departure:HH:mm} to {sailing.To} is cancelled. {decision.Reason}", cancellation);
            }
        }

        return decisions;
    }

    private async Task<Decision> DecideAsync(Sailing sailing, CancellationToken cancellation)
    {
        if (!await wind.MayLeaveAsync(sailing.From, cancellation))
        {
            return new(sailing, false, "Too much wind.");
        }

        return await depth.MayLeaveAsync(fleet.Find(sailing.Vessel), sailing.From, cancellation)
            ? new(sailing, true, "")
            : new(sailing, false, "Not enough water.");
    }
}

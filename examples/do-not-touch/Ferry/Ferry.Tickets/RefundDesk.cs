using Ferry.Timetable;

namespace Ferry.Tickets;

/// <summary>Gives the money back for every sailing that did not go.</summary>
public sealed class RefundDesk(ITicketStore store)
{
    public async Task<IReadOnlyList<Refund>> RefundAsync(DateOnly day, IReadOnlyList<Decision> decisions, CancellationToken cancellation)
    {
        var cancelled = decisions.Where(one => !one.Goes).Select(one => one.Sailing.Departure).ToHashSet();
        var tickets = await store.OnAsync(day, cancellation);
        return [.. tickets.Where(one => cancelled.Contains(one.Departure)).Select(one => new Refund(one.Number, one.Price))];
    }
}

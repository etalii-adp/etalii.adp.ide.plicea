using System.Collections.Concurrent;

namespace Ferry.Tickets;

/// <summary>Keeps tickets for as long as the program runs.</summary>
public sealed class MemoryTicketStore : ITicketStore
{
    private readonly ConcurrentQueue<Ticket> _tickets = new();

    public Task AddAsync(Ticket ticket, CancellationToken cancellation)
    {
        _tickets.Enqueue(ticket);
        return Task.CompletedTask;
    }

    public Task<IReadOnlyList<Ticket>> OnAsync(DateOnly day, CancellationToken cancellation) =>
        Task.FromResult<IReadOnlyList<Ticket>>([.. _tickets.Where(one => one.Day == day)]);
}

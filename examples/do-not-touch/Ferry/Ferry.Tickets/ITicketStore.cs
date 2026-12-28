namespace Ferry.Tickets;

/// <summary>Keeps the tickets that were sold.</summary>
public interface ITicketStore
{
    Task AddAsync(Ticket ticket, CancellationToken cancellation);

    Task<IReadOnlyList<Ticket>> OnAsync(DateOnly day, CancellationToken cancellation);
}

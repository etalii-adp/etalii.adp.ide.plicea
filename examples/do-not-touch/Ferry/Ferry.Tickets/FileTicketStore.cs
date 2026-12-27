using System.Text.Json;

namespace Ferry.Tickets;

/// <summary>Keeps the tickets of a day in a file, one on each line.</summary>
public sealed class FileTicketStore(TicketFolder folder) : ITicketStore
{
    private readonly SemaphoreSlim _one = new(1, 1);

    public async Task AddAsync(Ticket ticket, CancellationToken cancellation)
    {
        await _one.WaitAsync(cancellation);
        try
        {
            await File.AppendAllLinesAsync(FileOf(ticket.Day), [JsonSerializer.Serialize(ticket)], cancellation);
        }
        finally
        {
            _one.Release();
        }
    }

    public async Task<IReadOnlyList<Ticket>> OnAsync(DateOnly day, CancellationToken cancellation)
    {
        if (!File.Exists(FileOf(day)))
        {
            return [];
        }

        var lines = await File.ReadAllLinesAsync(FileOf(day), cancellation);
        return [.. lines.Select(line => JsonSerializer.Deserialize<Ticket>(line)!)];
    }

    private string FileOf(DateOnly day) => Path.Combine(folder.Path, $"{day:yyyy-MM-dd}.tickets");
}

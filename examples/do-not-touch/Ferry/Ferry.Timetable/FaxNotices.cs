namespace Ferry.Timetable;

/// <summary>Sends a notice to the harbour master, by fax.</summary>
public sealed class FaxNotices(FaxMachine fax) : INotices
{
    public Task TellAsync(string message, CancellationToken cancellation) => fax.SendAsync("Harbour master", message, cancellation);
}

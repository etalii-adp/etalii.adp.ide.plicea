namespace Ferry.Timetable;

/// <summary>The fax machine in the hall. Please keep the paper dry.</summary>
public sealed class FaxMachine(TextWriter paper)
{
    public Task SendAsync(string to, string message, CancellationToken cancellation) =>
        paper.WriteLineAsync($"FAX to {to}: {message.ToUpperInvariant()}".AsMemory(), cancellation);
}

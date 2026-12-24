namespace Atlas.ConsoleClient.Journals;

/// <summary>Keeps nothing, as the console does until appsettings.json asks for a journal.</summary>
public sealed class NoJournal : IJournal
{
    public Task WriteAsync(string entry, CancellationToken cancellationToken) => Task.CompletedTask;
}

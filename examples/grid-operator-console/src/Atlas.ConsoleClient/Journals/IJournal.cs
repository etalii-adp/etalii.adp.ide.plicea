namespace Atlas.ConsoleClient.Journals;

/// <summary>Where the console keeps what was asked of it.</summary>
public interface IJournal
{
    Task WriteAsync(string entry, CancellationToken cancellationToken);
}

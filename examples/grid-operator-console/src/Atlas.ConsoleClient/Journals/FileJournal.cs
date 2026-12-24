using System.Globalization;

namespace Atlas.ConsoleClient.Journals;

/// <summary>Keeps a line for each command in atlas.log, in the folder the console was started in.</summary>
public sealed class FileJournal(TimeProvider clock) : IJournal
{
    public Task WriteAsync(string entry, CancellationToken cancellationToken) =>
        File.AppendAllTextAsync(
            "atlas.log",
            string.Create(CultureInfo.InvariantCulture, $"{clock.GetUtcNow():u} {entry}{Environment.NewLine}"),
            cancellationToken);
}

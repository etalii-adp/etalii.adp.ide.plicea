namespace Atlas.ConsoleClient.Commands;

/// <summary>One command of the console, such as <c>atlas outages</c>.</summary>
public interface ICommand
{
    string Name { get; }

    /// <summary>The options it takes, as the help shows them.</summary>
    string Options { get; }

    string Help { get; }

    Task RunAsync(CommandLine line, TextWriter output, CancellationToken cancellationToken);
}

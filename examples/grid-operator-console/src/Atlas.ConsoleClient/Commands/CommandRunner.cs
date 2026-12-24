using Atlas.ConsoleClient.Journals;
using Atlas.ConsoleClient.Rendering;
using Atlas.Platform;

namespace Atlas.ConsoleClient.Commands;

/// <summary>Runs the command that was typed, the first one where none was, and says what went wrong in words.</summary>
public sealed class CommandRunner(IReadOnlyList<ICommand> commands, TextWriter output, TextWriter errors)
{
    public const int Done = 0;
    public const int Failed = 1;
    public const int Misused = 2;

    /// <summary>Keeps which commands were run.</summary>
    public IJournal Journal { get; init; } = new NoJournal();

    public async Task<int> RunAsync(IReadOnlyList<string> args, CancellationToken cancellationToken)
    {
        if (args is ["help" or "--help" or "-h", ..])
        {
            WriteHelp(output);
            return Done;
        }

        var command = args.Count == 0 ? commands[0] : commands.FirstOrDefault(command => command.Name == args[0]);
        if (command is null)
        {
            await errors.WriteLineAsync($"There is no command {args[0]}.");
            WriteHelp(errors);
            return Misused;
        }

        try
        {
            await Journal.WriteAsync(string.Join(' ', args.Prepend("atlas")), cancellationToken);
            await command.RunAsync(CommandLine.Parse([.. args.Skip(1)]), output, cancellationToken);
            return Done;
        }
        catch (FormatException problem)
        {
            await errors.WriteLineAsync(problem.Message);
            return Misused;
        }
        catch (PlatformException problem)
        {
            await errors.WriteLineAsync(problem.Message);
            await errors.WriteLineAsync("Start the service, or leave out --live to see the sample.");
            return Failed;
        }
        catch (OperationCanceledException)
        {
            await errors.WriteLineAsync("Stopped before there was an answer.");
            return Failed;
        }
    }

    private void WriteHelp(TextWriter writer)
    {
        writer.WriteLine("Usage: atlas [COMMAND] [options] [--live]");
        writer.WriteLine();
        var table = new Table("Command", "Options", "What it shows");
        foreach (var command in commands)
        {
            table.Add(command.Name, command.Options, command.Help);
        }

        table.WriteTo(writer);
        writer.WriteLine();
        writer.WriteLine("--live asks the running services instead of the sample.");
    }
}

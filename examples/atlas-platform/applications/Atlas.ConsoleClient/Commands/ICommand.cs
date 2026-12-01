namespace Atlas.ConsoleClient.Commands;

// One command of the console client, such as atlas outages.
public interface ICommand
{
    string Name { get; }
    string Help { get; }

    // Runs the command and returns the exit code of the process.
    Task<int> RunAsync(string[] args, CancellationToken cancellationToken);
}

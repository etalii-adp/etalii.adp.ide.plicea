namespace Wheels.Backend;

/// <summary>Says it in the log of the program.</summary>
public sealed class LogNotifier(ILogger<LogNotifier> log) : INotifier
{
    public Task TellAsync(string neighbour, string message, CancellationToken cancellation)
    {
        log.LogInformation("To {Neighbour}: {Message}", neighbour, message);
        return Task.CompletedTask;
    }
}

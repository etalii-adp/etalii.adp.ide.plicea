namespace Wheels.Backend.Tests;

/// <summary>A clock that stands still at noon.</summary>
public sealed class Noon : TimeProvider
{
    public static DateTimeOffset Now { get; } = new(2027, 5, 1, 12, 0, 0, TimeSpan.Zero);

    public override DateTimeOffset GetUtcNow() => Now;
}

/// <summary>Remembers what the neighbours were told.</summary>
public sealed class Told : INotifier
{
    public List<string> Messages { get; } = [];

    public Task TellAsync(string neighbour, string message, CancellationToken cancellation)
    {
        Messages.Add($"{neighbour}: {message}");
        return Task.CompletedTask;
    }
}

/// <summary>A lock that counts how often it opened.</summary>
public sealed class CountingLock : IBikeLock
{
    public int Opened { get; private set; }

    public Task OpenAsync(string bikeId, CancellationToken cancellation)
    {
        Opened++;
        return Task.CompletedTask;
    }
}

namespace Wheels.Backend;

/// <summary>A lock for the desk of a developer: it only says that it opened.</summary>
public sealed class SimulatedLock(ILogger<SimulatedLock> log) : IBikeLock
{
    public Task OpenAsync(string bikeId, CancellationToken cancellation)
    {
        log.LogInformation("Click. {Bike} is open", bikeId);
        return Task.CompletedTask;
    }
}

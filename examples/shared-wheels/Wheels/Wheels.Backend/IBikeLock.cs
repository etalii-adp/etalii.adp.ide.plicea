namespace Wheels.Backend;

/// <summary>The lock on a bike.</summary>
public interface IBikeLock
{
    Task OpenAsync(string bikeId, CancellationToken cancellation);
}

namespace Wheels.Backend;

/// <summary>Tells a neighbour something.</summary>
public interface INotifier
{
    Task TellAsync(string neighbour, string message, CancellationToken cancellation);
}

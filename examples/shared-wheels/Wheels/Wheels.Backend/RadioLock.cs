using System.Net.Sockets;
using System.Text;

namespace Wheels.Backend;

/// <summary>Opens the lock over the radio gateway of the neighbourhood.</summary>
public sealed class RadioLock(IConfiguration settings) : IBikeLock
{
    public async Task OpenAsync(string bikeId, CancellationToken cancellation)
    {
        using var gateway = new UdpClient(settings["Gateway"] ?? "localhost", 1700);
        await gateway.SendAsync(Encoding.UTF8.GetBytes($"open {bikeId}"), cancellation);
    }
}

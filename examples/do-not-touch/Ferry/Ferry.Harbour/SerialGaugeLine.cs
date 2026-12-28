using System.Globalization;
using System.Net.Sockets;
using System.Text;

namespace Ferry.Harbour;

/// <summary>Talks to an instrument over the network, one line there and one line back.</summary>
public sealed class SerialGaugeLine(GaugeAddress address) : IGaugeLine
{
    public async Task<int> AskAsync(string question, CancellationToken cancellation)
    {
        using var client = new TcpClient();
        await client.ConnectAsync(address.Host, address.Port, cancellation);
        await using var stream = client.GetStream();
        await stream.WriteAsync(Encoding.ASCII.GetBytes(question + "\r\n"), cancellation);
        using var reader = new StreamReader(stream, Encoding.ASCII);
        var answer = await reader.ReadLineAsync(cancellation);
        return int.Parse(answer ?? "0", CultureInfo.InvariantCulture);
    }
}

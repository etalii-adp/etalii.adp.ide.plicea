namespace Ferry.Harbour;

/// <summary>The float in the harbour wall, that goes up and down with the tide.</summary>
public sealed class FloatGauge(IGaugeLine line) : IDepthGauge
{
    public async Task<decimal> ReadAsync(Berth berth, CancellationToken cancellation)
    {
        var centimetres = await line.AskAsync("FLOAT " + berth.Harbour, cancellation);
        // The zero of the float lies 40 cm below the zero of the sea chart: docs/logbook/2019-11-14.md
        return centimetres / 100m - 0.40m;
    }
}

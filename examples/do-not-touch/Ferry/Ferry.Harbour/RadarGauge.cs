namespace Ferry.Harbour;

/// <summary>The radar on a pole above the water. It measures from the zero of the sea chart.</summary>
public sealed class RadarGauge(IGaugeLine line) : IDepthGauge
{
    private const decimal PoleAboveChartZero = 6.50m;

    public async Task<decimal> ReadAsync(Berth berth, CancellationToken cancellation)
    {
        var distance = await line.AskAsync("RADAR " + berth.Harbour, cancellation);
        return PoleAboveChartZero - (distance / 100m);
    }
}

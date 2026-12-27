namespace Ferry.Harbour;

/// <summary>Says whether there is enough water for a ferry to leave.</summary>
public sealed class DepthCheck(IDepthGauge gauge, IHarbours harbours)
{
    public async Task<decimal> DepthAtAsync(string harbour, CancellationToken cancellation)
    {
        var berth = harbours.Find(harbour);
        var tide = await gauge.ReadAsync(berth, cancellation);

        return berth.ChartedDepth + tide;
    }

    public async Task<bool> MayLeaveAsync(Vessel vessel, string harbour, CancellationToken cancellation) =>
        await DepthAtAsync(harbour, cancellation) >= vessel.Needs;
}

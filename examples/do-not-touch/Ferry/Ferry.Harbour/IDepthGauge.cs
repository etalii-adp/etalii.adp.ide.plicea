namespace Ferry.Harbour;

/// <summary>Says how high the tide stands at a berth, in metres.</summary>
public interface IDepthGauge
{
    Task<decimal> ReadAsync(Berth berth, CancellationToken cancellation);
}

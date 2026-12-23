namespace Atlas.Platform.Outages;

/// <summary>Where the outages of the grid come from.</summary>
public interface IOutageSource
{
    Task<IReadOnlyList<Outage>> GetOutagesAsync(CancellationToken cancellationToken);
}

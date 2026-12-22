namespace Atlas.Platform.Outages;

/// <summary>The outages as the service of the Outage Dashboard serves them.</summary>
public sealed class HttpOutageSource(HttpClient http) : IOutageSource
{
    public Task<IReadOnlyList<Outage>> GetOutagesAsync(CancellationToken cancellationToken) =>
        PlatformJson.GetListAsync<Outage>(http, "api/outages", cancellationToken);
}

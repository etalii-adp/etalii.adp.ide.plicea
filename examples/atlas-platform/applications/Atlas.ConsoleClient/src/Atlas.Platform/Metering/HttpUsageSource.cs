namespace Atlas.Platform.Metering;

/// <summary>The usage as the service of the Smart Meter Hub serves it.</summary>
public sealed class HttpUsageSource(HttpClient http) : IUsageSource
{
    public Task<IReadOnlyList<HouseholdUsage>> GetUsageAsync(CancellationToken cancellationToken) =>
        PlatformJson.GetListAsync<HouseholdUsage>(http, "usage", cancellationToken);
}

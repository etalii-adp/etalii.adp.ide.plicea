namespace Atlas.Platform.Metering;

/// <summary>Where the usage of the households comes from.</summary>
public interface IUsageSource
{
    Task<IReadOnlyList<HouseholdUsage>> GetUsageAsync(CancellationToken cancellationToken);
}

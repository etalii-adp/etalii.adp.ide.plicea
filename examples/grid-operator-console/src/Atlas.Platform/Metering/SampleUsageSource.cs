namespace Atlas.Platform.Metering;

/// <summary>The usage of five households on a day in November 2026, for when no service runs.</summary>
public sealed class SampleUsageSource : IUsageSource
{
    private static readonly IReadOnlyList<HouseholdUsage> _usage =
    [
        new("canal-side-12", 14_920, 96),
        new("elm-street-4", 9_310, 96),
        new("mill-road-7", 6_480, 95),
        new("oak-lane-1", 4_275, 96),
        new("station-square-3", 11_640, 92),
    ];

    public Task<IReadOnlyList<HouseholdUsage>> GetUsageAsync(CancellationToken cancellationToken) => Task.FromResult(_usage);
}

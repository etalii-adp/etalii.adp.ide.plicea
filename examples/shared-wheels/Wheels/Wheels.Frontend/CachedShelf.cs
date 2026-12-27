using Microsoft.Extensions.Caching.Memory;
using Wheels.Shared;

namespace Wheels.Frontend;

/// <summary>Asks for the bikes once a minute: a street does not get a new bike more often.</summary>
public sealed class CachedShelf(IWheels wheels, IMemoryCache cache) : IShelf
{
    private static readonly TimeSpan _fresh = TimeSpan.FromMinutes(1);

    public async Task<IReadOnlyList<Bike>> BikesAsync(CancellationToken cancellation)
    {
        if (cache.Get<IReadOnlyList<Bike>>(nameof(CachedShelf)) is { } kept)
        {
            return kept;
        }
        return cache.Set(nameof(CachedShelf), await wheels.BikesAsync(cancellation), _fresh);
    }
}

using Microsoft.Extensions.Caching.Memory;
using Wheels.Shared;
using Xunit;

namespace Wheels.Frontend.Tests;

public sealed class CachedShelfTests
{
    [Fact]
    public async Task The_backend_is_asked_once()
    {
        var wheels = new Counting();
        using var cache = new MemoryCache(new MemoryCacheOptions());
        var shelf = new CachedShelf(wheels, cache);

        await shelf.BikesAsync(CancellationToken.None);
        await shelf.BikesAsync(CancellationToken.None);

        Assert.Equal(1, wheels.Asked);
    }

    /// <summary>A backend that counts how often it is asked for its bikes.</summary>
    private sealed class Counting : IWheels
    {
        public int Asked { get; private set; }

        public Task<IReadOnlyList<Bike>> BikesAsync(CancellationToken cancellation)
        {
            Asked++;
            return Task.FromResult<IReadOnlyList<Bike>>([]);
        }

        public Task<BookingAnswer> BookAsync(BookingRequest request, CancellationToken cancellation) =>
            throw new NotSupportedException();
    }
}

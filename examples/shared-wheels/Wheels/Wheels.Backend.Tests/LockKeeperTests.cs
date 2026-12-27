using Wheels.Shared;
using Xunit;

namespace Wheels.Backend.Tests;

public sealed class LockKeeperTests
{
    private readonly MemoryBikeStore _store = new();
    private readonly CountingLock _lock = new();

    [Theory]
    [InlineData("Mila", null, 1)]
    [InlineData("Noor", "Somebody else booked this bike", 0)]
    public async Task The_lock_opens_for_the_one_who_booked(string neighbour, string? refused, int opened)
    {
        await _store.TryAddAsync(new Booking("1", "big-blue", "Mila", Noon.Now, Noon.Now.AddHours(1), 2.50m), CancellationToken.None);

        Assert.Equal(refused, await OpenAsync(neighbour));
        Assert.Equal(opened, _lock.Opened);
    }

    [Fact]
    public async Task A_bike_that_nobody_booked_stays_locked() =>
        Assert.Equal("Nobody booked this bike now", await OpenAsync("Mila"));

    private Task<string?> OpenAsync(string neighbour) =>
        new LockKeeper(_store, _lock, new Noon()).OpenAsync("big-blue", neighbour, CancellationToken.None);
}

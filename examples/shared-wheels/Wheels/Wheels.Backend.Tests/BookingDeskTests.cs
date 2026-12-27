using Wheels.Shared;
using Xunit;

namespace Wheels.Backend.Tests;

public sealed class BookingDeskTests
{
    private readonly Told _told = new();
    private readonly BookingDesk _desk;

    public BookingDeskTests() => _desk = new BookingDesk(new MemoryBikeStore(), new PricePerHour(), _told, new Noon());

    [Fact]
    public async Task A_free_bike_can_be_booked()
    {
        var answer = await BookAsync("Mila", 1, 3);

        Assert.Equal("Mila", answer.Booking?.Neighbour);
        Assert.Equal(["Mila: Big Blue is yours"], _told.Messages);
    }

    [Theory]
    [InlineData(1, 3)]
    [InlineData(2, 4)]
    [InlineData(0, 6)]
    public async Task A_bike_is_never_promised_to_two_neighbours(int from, int until)
    {
        await BookAsync("Mila", 1, 3);

        Assert.Equal("Big Blue is taken at that time", (await BookAsync("Noor", from, until)).Refused);
    }

    [Fact]
    public async Task A_bike_can_leave_the_moment_it_comes_back()
    {
        await BookAsync("Mila", 1, 3);

        Assert.Null((await BookAsync("Noor", 3, 5)).Refused);
    }

    [Theory]
    [InlineData(-1, 2)]
    [InlineData(3, 3)]
    [InlineData(1, 26)]
    public async Task A_booking_has_a_start_an_end_and_a_limit(int from, int until) =>
        Assert.NotNull((await BookAsync("Mila", from, until)).Refused);

    [Fact]
    public async Task Of_a_hundred_neighbours_at_once_one_gets_the_bike()
    {
        var answers = await Task.WhenAll(Enumerable.Range(0, 100).Select(one => Task.Run(() => BookAsync($"Neighbour {one}", 1, 2))));

        Assert.Single(answers, one => one.Booking is not null);
    }

    private Task<BookingAnswer> BookAsync(string neighbour, int from, int until) =>
        _desk.BookAsync(new BookingRequest("big-blue", neighbour, Noon.Now.AddHours(from), Noon.Now.AddHours(until)), CancellationToken.None);
}

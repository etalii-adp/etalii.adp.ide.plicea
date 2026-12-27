using Wheels.Shared;
using Xunit;

namespace Wheels.Frontend.Tests;

public sealed class BookingFormTests
{
    private readonly PageNotices _notices = new();

    [Fact]
    public async Task A_booking_is_said_on_the_page()
    {
        await BookAsync(new DemoWheels());

        Assert.StartsWith("It is yours", Assert.Single(_notices.All));
    }

    [Fact]
    public async Task A_refusal_is_said_in_the_words_of_the_backend()
    {
        await BookAsync(new Refusing());

        Assert.Equal("Old Red is taken at that time", Assert.Single(_notices.All));
    }

    private Task BookAsync(IWheels wheels) =>
        new BookingForm(wheels, _notices, TimeProvider.System).BookAsync("old-red", "Mila", 1, CancellationToken.None);

    /// <summary>A backend whose bikes are always away.</summary>
    private sealed class Refusing : IWheels
    {
        public Task<IReadOnlyList<Bike>> BikesAsync(CancellationToken cancellation) => Task.FromResult<IReadOnlyList<Bike>>([]);

        public Task<BookingAnswer> BookAsync(BookingRequest request, CancellationToken cancellation) =>
            Task.FromResult(BookingAnswer.No("Old Red is taken at that time"));
    }
}

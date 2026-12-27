using Wheels.Shared;

namespace Wheels.Frontend;

/// <summary>Answers by itself, for a look at the pages without a backend.</summary>
public sealed class DemoWheels : IWheels
{
    private static readonly IReadOnlyList<Bike> _bikes = [new("demo", "The Demo Bike", "Nowhere Lane", 1m)];

    public Task<IReadOnlyList<Bike>> BikesAsync(CancellationToken cancellation) => Task.FromResult(_bikes);

    public Task<BookingAnswer> BookAsync(BookingRequest request, CancellationToken cancellation) =>
        Task.FromResult(BookingAnswer.Yes(new Booking("demo", request.BikeId, request.Neighbour, request.From, request.Until, 0m)));
}

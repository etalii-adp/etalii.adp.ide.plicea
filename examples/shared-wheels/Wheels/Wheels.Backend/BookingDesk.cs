using Wheels.Shared;

namespace Wheels.Backend;

/// <summary>Promises a bike to a neighbour, and never to two of them at once.</summary>
public sealed class BookingDesk(IBikeStore store, IPricing pricing, INotifier notifier, TimeProvider clock) : IWheels
{
    private static readonly TimeSpan _longest = TimeSpan.FromHours(24);

    public Task<IReadOnlyList<Bike>> BikesAsync(CancellationToken cancellation) => store.BikesAsync(cancellation);

    public async Task<BookingAnswer> BookAsync(BookingRequest request, CancellationToken cancellation)
    {
        var bike = (await store.BikesAsync(cancellation)).FirstOrDefault(one => one.Id == request.BikeId);
        if (bike is null)
        {
            return BookingAnswer.No("There is no such bike");
        }
        if (request.Until <= request.From || request.From < clock.GetUtcNow())
        {
            return BookingAnswer.No("A booking starts in the future and ends after it starts");
        }
        if (request.Until - request.From > _longest)
        {
            return BookingAnswer.No("A bike is away for a day at most");
        }

        var price = pricing.For(bike, request.Until - request.From);
        var booking = new Booking(Guid.NewGuid().ToString("n")[..8], bike.Id, request.Neighbour, request.From, request.Until, price);
        if (!await store.TryAddAsync(booking, cancellation))
        {
            return BookingAnswer.No($"{bike.Name} is taken at that time");
        }

        await notifier.TellAsync(booking.Neighbour, $"{bike.Name} is yours", cancellation);
        return BookingAnswer.Yes(booking);
    }
}

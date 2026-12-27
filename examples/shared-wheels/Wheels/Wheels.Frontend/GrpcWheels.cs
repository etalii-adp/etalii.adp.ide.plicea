using Google.Protobuf.WellKnownTypes;
using Wheels.Shared;
using Wheels.Shared.Grpc;

namespace Wheels.Frontend;

/// <summary>Asks the backend over gRPC.</summary>
public sealed class GrpcWheels(WheelsService.WheelsServiceClient client) : IWheels
{
    public async Task<IReadOnlyList<Bike>> BikesAsync(CancellationToken cancellation)
    {
        var reply = await client.ListBikesAsync(new ListBikesRequest(), cancellationToken: cancellation);
        return [.. reply.Bikes.Select(one => new Bike(one.Id, one.Name, one.Street, (decimal)one.PricePerHour))];
    }

    public async Task<BookingAnswer> BookAsync(BookingRequest request, CancellationToken cancellation)
    {
        var asked = new BookRequest
        {
            BikeId = request.BikeId,
            Neighbour = request.Neighbour,
            From = request.From.ToTimestamp(),
            Until = request.Until.ToTimestamp(),
        };
        var reply = await client.BookAsync(asked, cancellationToken: cancellation);
        return reply.Refused.Length > 0
            ? BookingAnswer.No(reply.Refused)
            : BookingAnswer.Yes(new Booking(reply.BookingId, request.BikeId, request.Neighbour, request.From, request.Until, (decimal)reply.Price));
    }
}

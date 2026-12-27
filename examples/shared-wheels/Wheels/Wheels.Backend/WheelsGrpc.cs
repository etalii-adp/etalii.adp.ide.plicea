using Grpc.Core;
using Wheels.Shared;
using Wheels.Shared.Grpc;

namespace Wheels.Backend;

/// <summary>The backend for programs, and for the locks on the bikes: gRPC.</summary>
public sealed class WheelsGrpc(IWheels wheels, LockKeeper keeper) : WheelsService.WheelsServiceBase
{
    public override async Task<ListBikesReply> ListBikes(ListBikesRequest request, ServerCallContext context)
    {
        var reply = new ListBikesReply();
        foreach (var bike in await wheels.BikesAsync(context.CancellationToken))
        {
            reply.Bikes.Add(new BikeMessage { Id = bike.Id, Name = bike.Name, Street = bike.Street, PricePerHour = (double)bike.PricePerHour });
        }
        return reply;
    }

    public override async Task<BookReply> Book(BookRequest request, ServerCallContext context)
    {
        var asked = new BookingRequest(request.BikeId, request.Neighbour, request.From.ToDateTimeOffset(), request.Until.ToDateTimeOffset());
        var answer = await wheels.BookAsync(asked, context.CancellationToken);
        return answer.Booking is { } booking
            ? new BookReply { BookingId = booking.Id, Price = (double)booking.Price }
            : new BookReply { Refused = answer.Refused };
    }

    public override async Task<OpenLockReply> OpenLock(OpenLockRequest request, ServerCallContext context)
    {
        var refused = await keeper.OpenAsync(request.BikeId, request.Neighbour, context.CancellationToken);
        return new OpenLockReply { Opened = refused is null, Reason = refused ?? "" };
    }
}

namespace Wheels.Shared;

/// <summary>What the backend promises and the frontend asks, whichever way the question travels.</summary>
public interface IWheels
{
    Task<IReadOnlyList<Bike>> BikesAsync(CancellationToken cancellation);

    Task<BookingAnswer> BookAsync(BookingRequest request, CancellationToken cancellation);
}

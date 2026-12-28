namespace Ferry.Tickets;

/// <summary>The fares as the council set them.</summary>
public sealed class FareTable : IFares
{
    public decimal PriceOf(Passenger passenger, DateOnly day) => passenger switch
    {
        Passenger.Adult => 12.50m,
        Passenger.Child => 6.25m,
        Passenger.Islander => 3.00m,
        Passenger.Bike => 4.00m,
        Passenger.Dog => 0m,
        _ => throw new ArgumentOutOfRangeException(nameof(passenger)),
    };
}

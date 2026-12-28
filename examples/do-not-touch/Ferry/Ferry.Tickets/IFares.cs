namespace Ferry.Tickets;

/// <summary>Knows what a crossing costs.</summary>
public interface IFares
{
    decimal PriceOf(Passenger passenger, DateOnly day);
}

namespace Ferry.Tickets;

/// <summary>A place on a sailing.</summary>
public sealed record Ticket(string Number, DateOnly Day, TimeOnly Departure, Passenger Passenger, decimal Price);

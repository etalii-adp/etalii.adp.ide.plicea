using Ferry.Tickets;

namespace Ferry.Service;

/// <summary>What somebody wants to buy.</summary>
public sealed record TicketRequest(DateOnly Day, TimeOnly Departure, Passenger Passenger);

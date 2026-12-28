namespace Ferry.Tickets;

/// <summary>Money that goes back.</summary>
public sealed record Refund(string Ticket, decimal Amount);

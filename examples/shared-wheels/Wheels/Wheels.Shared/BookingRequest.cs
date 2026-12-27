namespace Wheels.Shared;

/// <summary>What a neighbour asks for: one bike, from one moment until another.</summary>
public sealed record BookingRequest(string BikeId, string Neighbour, DateTimeOffset From, DateTimeOffset Until);

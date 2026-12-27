namespace Wheels.Shared;

/// <summary>A bike that is promised to one neighbour.</summary>
public sealed record Booking(string Id, string BikeId, string Neighbour, DateTimeOffset From, DateTimeOffset Until, decimal Price)
{
    /// <summary>Whether somebody else wants the bike while it is away.</summary>
    public bool Overlaps(DateTimeOffset from, DateTimeOffset until) => from < Until && From < until;
}

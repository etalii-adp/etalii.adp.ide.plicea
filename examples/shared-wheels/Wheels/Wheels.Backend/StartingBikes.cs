using Wheels.Shared;

namespace Wheels.Backend;

/// <summary>The bikes the neighbourhood starts with.</summary>
public static class StartingBikes
{
    public static IReadOnlyList<Bike> All { get; } =
    [
        new("big-blue", "Big Blue", "Mill Street", 2.50m),
        new("old-red", "Old Red", "Canal Road", 1.50m),
        new("the-long-one", "The Long One", "Station Square", 3.00m),
    ];
}

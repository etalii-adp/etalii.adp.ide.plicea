namespace Ferry.Timetable;

/// <summary>The timetable as it is on the leaflet.</summary>
public sealed class PrintedTimetable : ITimetable
{
    private static readonly Sailing[] _winter =
    [
        new(new(6, 30), "North Harbour", "Gull Island", "Marigold"),
        new(new(8, 10), "Gull Island", "North Harbour", "Marigold"),
        new(new(12, 15), "North Harbour", "Gull Island", "Bluebell"),
        new(new(17, 45), "Gull Island", "North Harbour", "Bluebell"),
    ];

    private static readonly Sailing[] _summer =
    [
        .. _winter,
        new(new(10, 0), "North Harbour", "Gull Island", "Old Hendrik"),
        new(new(20, 30), "Gull Island", "North Harbour", "Marigold"),
    ];

    public IReadOnlyList<Sailing> On(DateOnly day) => Seasons.Of(day) == Season.Summer ? _summer : _winter;
}

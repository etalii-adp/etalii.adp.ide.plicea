using Ferry.Timetable;

namespace Ferry.Tests;

public sealed class TimetableTests
{
    private readonly PrintedTimetable _timetable = new();

    [Fact]
    public void Four_sailings_in_winter() => Assert.Equal(4, _timetable.On(new(2026, 1, 12)).Count);

    [Fact]
    public void Six_sailings_in_summer() => Assert.Equal(6, _timetable.On(new(2026, 7, 12)).Count);
}

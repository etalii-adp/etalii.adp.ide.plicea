namespace Ferry.Timetable;

/// <summary>Knows which season a day is in.</summary>
public static class Seasons
{
    public static Season Of(DateOnly day) => day.Month is >= 4 and <= 9 ? Season.Summer : Season.Winter;
}

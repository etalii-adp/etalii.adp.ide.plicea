namespace Ferry.Timetable;

/// <summary>One departure of one ferry.</summary>
public sealed record Sailing(TimeOnly Departure, string From, string To, string Vessel);

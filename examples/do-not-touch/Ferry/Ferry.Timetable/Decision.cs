namespace Ferry.Timetable;

/// <summary>Whether a sailing goes, and if not, why.</summary>
public sealed record Decision(Sailing Sailing, bool Goes, string Reason);

namespace Ferry.Timetable;

/// <summary>Knows what sails on a day.</summary>
public interface ITimetable
{
    IReadOnlyList<Sailing> On(DateOnly day);
}

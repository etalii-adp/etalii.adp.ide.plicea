namespace Ferry.Timetable;

/// <summary>Tells people that something changed.</summary>
public interface INotices
{
    Task TellAsync(string message, CancellationToken cancellation);
}

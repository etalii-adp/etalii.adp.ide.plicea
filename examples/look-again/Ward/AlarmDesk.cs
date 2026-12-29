namespace Ward;

/// <summary>Tells a nurse whose heart needs them.</summary>
public sealed class AlarmDesk(IHeartMonitor monitor, IPatientFile patient, IPager pager)
{
    public string Raise()
    {
        var message = $"{patient.Name}: {monitor.BeatsPerMinute} beats a minute";
        pager.Send(message);
        return message;
    }
}

namespace Ferry.Timetable;

/// <summary>Sends a notice to everybody on the list.</summary>
public sealed class MailNotices(MailList list, TextWriter post) : INotices
{
    public async Task TellAsync(string message, CancellationToken cancellation)
    {
        foreach (var address in list.Addresses)
        {
            await post.WriteLineAsync($"To {address}: {message}".AsMemory(), cancellation);
        }
    }
}

namespace Wheels.Backend;

/// <summary>Hands the message to a mail service.</summary>
public sealed class MailNotifier(HttpClient http, IConfiguration settings) : INotifier
{
    public async Task TellAsync(string neighbour, string message, CancellationToken cancellation)
    {
        using var answer = await http.PostAsJsonAsync(settings["MailService"], new { To = neighbour, Text = message }, cancellation);
        answer.EnsureSuccessStatusCode();
    }
}

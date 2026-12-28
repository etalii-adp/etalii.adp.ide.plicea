namespace Ferry.Tickets;

/// <summary>Gives every ticket a number that can be read aloud over the noise of an engine.</summary>
public sealed class TicketNumbers
{
    private const string Letters = "ABCDEFGHJKLMNPRSTUVWXYZ";
    private int _last;

    public string Next(DateOnly day)
    {
        var number = Interlocked.Increment(ref _last);
        return $"{Letters[day.DayOfYear % Letters.Length]}{Letters[number % Letters.Length]}-{number:0000}";
    }
}

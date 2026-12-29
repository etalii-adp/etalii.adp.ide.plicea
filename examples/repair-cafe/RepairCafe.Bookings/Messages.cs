namespace RepairCafe.Bookings;

public interface IClock
{
    DateOnly Today { get; }
}

public sealed class SystemClock : IClock
{
    public DateOnly Today => DateOnly.FromDateTime(DateTime.Now);
}

/// <summary>Tells a visitor something.</summary>
public interface INotifier
{
    void Tell(string visitor, string text);
}

/// <summary>Writes it in the console, for development.</summary>
public sealed class ConsoleNotifier : INotifier
{
    public void Tell(string visitor, string text) => Console.WriteLine($"To {visitor}: {text}");
}

/// <summary>Sends it as a text message.</summary>
public sealed class TextMessageNotifier(ISmsGateway gateway) : INotifier
{
    public void Tell(string visitor, string text) => gateway.Send(visitor, text);
}

/// <summary>What sends text messages for us.</summary>
public interface ISmsGateway
{
    void Send(string to, string text);
}

public sealed class SmsGateway : ISmsGateway
{
    public void Send(string to, string text) => Console.WriteLine($"SMS to {to}: {text}");
}

/// <summary>Reminds everybody who comes today.</summary>
public sealed class Reminders(IRepairStore store, INotifier notifier, IClock clock)
{
    public int SendForToday()
    {
        var today = store.On(clock.Today);
        foreach (var booking in today)
        {
            notifier.Tell(booking.Visitor, $"See you today with your {booking.Thing}.");
        }
        return today.Count;
    }
}

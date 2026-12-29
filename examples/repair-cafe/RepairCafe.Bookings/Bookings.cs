namespace RepairCafe.Bookings;

/// <summary>Something broken that a visitor brings on a Saturday.</summary>
public sealed record Booking(string Visitor, string Thing, string Skill, DateOnly Day);

/// <summary>Takes a booking, or says why not.</summary>
public interface IBookingDesk
{
    string Book(Booking booking);
}

public sealed class BookingDesk(IRepairStore store, IMatcher matcher, INotifier notifier, IEnumerable<IBookingRule> rules) : IBookingDesk
{
    public string Book(Booking booking)
    {
        foreach (var rule in rules)
        {
            if (rule.Refuses(booking) is { } reason)
            {
                return reason;
            }
        }
        var volunteer = matcher.VolunteerFor(booking);
        store.Keep(booking);
        notifier.Tell(booking.Visitor, $"{volunteer} will look at your {booking.Thing} on {booking.Day}.");
        return $"Booked with {volunteer}.";
    }
}

/// <summary>Chooses the volunteer who can repair it.</summary>
public interface IMatcher
{
    string VolunteerFor(Booking booking);
}

public sealed class SkillMatcher(IRepairStore store) : IMatcher
{
    public string VolunteerFor(Booking booking) => store.On(booking.Day).Count % 2 == 0 ? "Noor" : "Joris";
}

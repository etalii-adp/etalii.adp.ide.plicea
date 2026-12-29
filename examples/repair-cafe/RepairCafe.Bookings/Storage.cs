using System.Collections.Concurrent;

namespace RepairCafe.Bookings;

/// <summary>Where the bookings are kept.</summary>
public interface IRepairStore
{
    void Keep(Booking booking);
    IReadOnlyList<Booking> On(DateOnly day);
}

/// <summary>Kept while the program runs, for development.</summary>
public sealed class MemoryRepairStore : IRepairStore
{
    private readonly ConcurrentQueue<Booking> _bookings = new();

    public void Keep(Booking booking) => _bookings.Enqueue(booking);
    public IReadOnlyList<Booking> On(DateOnly day) => [.. _bookings.Where(one => one.Day == day)];
}

/// <summary>Kept in a database, with a connection for each request.</summary>
public sealed class SqliteRepairStore(Database database) : IRepairStore
{
    public void Keep(Booking booking) => database.Insert(booking);
    public IReadOnlyList<Booking> On(DateOnly day) => database.Select(day);
}

/// <summary>One connection to the database. This example keeps the rows in a list in its place.</summary>
public sealed class Database
{
    private static readonly List<Booking> _rows = [];

    public void Insert(Booking booking) => _rows.Add(booking);
    public IReadOnlyList<Booking> Select(DateOnly day) => [.. _rows.Where(one => one.Day == day)];
}

/// <summary>Writes the bookings as a file. Nobody asks for it any more.</summary>
public sealed class CsvExport(IRepairStore store)
{
    public string Of(DateOnly day) => string.Join('\n', store.On(day).Select(one => $"{one.Visitor};{one.Thing}"));
}

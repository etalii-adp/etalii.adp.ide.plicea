using System.Globalization;
using Microsoft.Data.Sqlite;
using Wheels.Shared;

namespace Wheels.Backend;

/// <summary>Keeps the bookings in a database, over a connection that belongs to one request.</summary>
public sealed class SqliteBikeStore(SqliteConnection connection) : IBikeStore
{
    private const string Table =
        "CREATE TABLE IF NOT EXISTS bookings (id TEXT PRIMARY KEY, bike TEXT, neighbour TEXT, starts INTEGER, ends INTEGER, price TEXT)";

    public Task<IReadOnlyList<Bike>> BikesAsync(CancellationToken cancellation) => Task.FromResult(StartingBikes.All);

    public async Task<Booking?> CurrentAsync(string bikeId, DateTimeOffset at, CancellationToken cancellation)
    {
        var found = await ReadAsync("bike = $bike AND starts <= $from AND $from < ends", bikeId, at, at, cancellation);
        return found.Count > 0 ? found[0] : null;
    }

    public Task<IReadOnlyList<Booking>> EndingAsync(DateTimeOffset from, DateTimeOffset until, CancellationToken cancellation) =>
        ReadAsync("ends > $from AND ends <= $until", "", from, until, cancellation);

    public async Task<bool> TryAddAsync(Booking booking, CancellationToken cancellation)
    {
        await using var command = await CommandAsync(
            "INSERT INTO bookings SELECT $id, $bike, $neighbour, $from, $until, $price "
                + "WHERE NOT EXISTS (SELECT 1 FROM bookings WHERE bike = $bike AND $from < ends AND starts < $until)",
            booking.BikeId,
            booking.From,
            booking.Until,
            cancellation);
        command.Parameters.AddWithValue("$id", booking.Id);
        command.Parameters.AddWithValue("$neighbour", booking.Neighbour);
        command.Parameters.AddWithValue("$price", booking.Price.ToString(CultureInfo.InvariantCulture));
        return await command.ExecuteNonQueryAsync(cancellation) == 1;
    }

    private async Task<IReadOnlyList<Booking>> ReadAsync(string where, string bikeId, DateTimeOffset from, DateTimeOffset until, CancellationToken cancellation)
    {
        await using var command = await CommandAsync(
            $"SELECT id, bike, neighbour, starts, ends, price FROM bookings WHERE {where}", bikeId, from, until, cancellation);
        await using var reader = await command.ExecuteReaderAsync(cancellation);
        var found = new List<Booking>();
        while (await reader.ReadAsync(cancellation))
        {
            found.Add(new Booking(
                reader.GetString(0),
                reader.GetString(1),
                reader.GetString(2),
                DateTimeOffset.FromUnixTimeSeconds(reader.GetInt64(3)),
                DateTimeOffset.FromUnixTimeSeconds(reader.GetInt64(4)),
                decimal.Parse(reader.GetString(5), CultureInfo.InvariantCulture)));
        }
        return found;
    }

    private async Task<SqliteCommand> CommandAsync(string text, string bikeId, DateTimeOffset from, DateTimeOffset until, CancellationToken cancellation)
    {
        if (connection.State != System.Data.ConnectionState.Open)
        {
            await connection.OpenAsync(cancellation);
            await using var table = connection.CreateCommand();
            table.CommandText = Table;
            await table.ExecuteNonQueryAsync(cancellation);
        }
        var command = connection.CreateCommand();
        command.CommandText = text;
        command.Parameters.AddWithValue("$bike", bikeId);
        command.Parameters.AddWithValue("$from", from.ToUnixTimeSeconds());
        command.Parameters.AddWithValue("$until", until.ToUnixTimeSeconds());
        return command;
    }
}

namespace Atlas.Grid.Metering;

/// <summary>A meter that sends its readings itself, and refuses one that is older than its last.</summary>
public sealed class SmartMeter(string id) : IMeter
{
    public string Id { get; } = id;

    public Reading? Last { get; private set; }

    public event ReadingTaken? Taken;

    /// <summary>Takes a reading, and tells whoever listens. Answers whether it was newer than the last.</summary>
    public bool Take(DateTimeOffset at, double amps, ReadingQuality quality = ReadingQuality.Measured)
    {
        if (Last is { } last && at <= last.At)
        {
            return false;
        }
        var reading = new Reading(Id, at, amps, quality);
        Last = reading;
        Taken?.Invoke(this, reading);
        return true;
    }
}

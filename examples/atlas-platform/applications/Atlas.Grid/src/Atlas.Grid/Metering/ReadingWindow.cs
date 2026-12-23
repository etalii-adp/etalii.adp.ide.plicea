namespace Atlas.Grid.Metering;

/// <summary>The latest readings of a meter, as many as fit.</summary>
public sealed class ReadingWindow(int capacity)
{
    private readonly Queue<Reading> _readings = new(capacity);

    public int Count => _readings.Count;

    /// <summary>The average current of the readings that were measured or estimated.</summary>
    public double AverageAmps =>
        _readings.Where(reading => reading.Quality != ReadingQuality.Missing).Select(reading => reading.Amps).DefaultIfEmpty(0).Average();

    public void Add(Reading reading)
    {
        if (_readings.Count == capacity)
        {
            _readings.Dequeue();
        }
        _readings.Enqueue(reading);
    }
}

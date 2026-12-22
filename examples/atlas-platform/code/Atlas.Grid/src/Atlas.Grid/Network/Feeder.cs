using Atlas.Grid.Losses;

namespace Atlas.Grid.Network;

/// <summary>A feeder of the grid: the segments of cable from the substation to its last customer, in order.</summary>
public sealed class Feeder(string name) : IGridElement
{
    private readonly List<Segment> _segments = [];

    public string Name { get; } = name;

    /// <summary>The voltage the feeder is run at.</summary>
    public VoltageLevel Voltage { get; init; } = VoltageLevel.Low;

    public IReadOnlyList<Segment> Segments => _segments;

    /// <summary>Adds the next segment, further from the substation.</summary>
    public Feeder Add(Segment segment)
    {
        ArgumentNullException.ThrowIfNull(segment);
        _segments.Add(segment);
        return this;
    }

    /// <summary>The resistance of the whole feeder, in ohms.</summary>
    public double Resistance => _segments.Sum(segment => segment.Resistance);

    /// <summary>The length of the whole feeder, in kilometres.</summary>
    public double LengthKm => _segments.Sum(segment => segment.LengthKm);

    /// <summary>What a balanced current loses as heat along the whole feeder, in watts.</summary>
    public double LossWatts(double amps) => LineLosses.ThreePhaseWatts(amps, Resistance);

    /// <summary>How much more current the weakest segment takes before it is overloaded; negative where it is.</summary>
    public double Headroom(double amps) => _segments.Count == 0 ? 0 : _segments.Min(segment => segment.RatedAmps) - amps;

    /// <summary>Whether a current is more than the weakest segment is rated for.</summary>
    public bool IsOverloaded(double amps) => Headroom(amps) < 0;

    /// <summary>The segment that limits the feeder, the one rated for the least current.</summary>
    public Segment? Weakest => _segments.MinBy(segment => segment.RatedAmps);
}

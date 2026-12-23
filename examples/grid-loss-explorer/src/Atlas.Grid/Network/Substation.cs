namespace Atlas.Grid.Network;

/// <summary>A substation: its transformer and the feeders that leave it.</summary>
public sealed class Substation(string name, Transformer transformer) : IGridElement
{
    private readonly List<Feeder> _feeders = [];

    public string Name { get; } = name;

    public Transformer Transformer { get; } = transformer;

    public IReadOnlyList<Feeder> Feeders => _feeders;

    /// <summary>Connects a feeder, which has to be run at the voltage the transformer gives.</summary>
    public Substation Connect(Feeder feeder)
    {
        ArgumentNullException.ThrowIfNull(feeder);
        if (feeder.Voltage != Transformer.To)
        {
            throw new InvalidOperationException($"{feeder.Name} is run at {feeder.Voltage}, and {Transformer.Name} gives {Transformer.To}.");
        }
        _feeders.Add(feeder);
        return this;
    }
}

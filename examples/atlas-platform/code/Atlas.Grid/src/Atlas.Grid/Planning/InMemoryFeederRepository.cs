using Atlas.Grid.Network;

namespace Atlas.Grid.Planning;

/// <summary>Feeders that are kept in memory, by their names.</summary>
public sealed class InMemoryFeederRepository : IFeederRepository
{
    private readonly Dictionary<string, Feeder> _feeders = new(StringComparer.OrdinalIgnoreCase);

    public IReadOnlyCollection<Feeder> All => _feeders.Values;

    public void Add(Feeder feeder)
    {
        ArgumentNullException.ThrowIfNull(feeder);
        _feeders[feeder.Name] = feeder;
    }

    public Feeder? Find(string name) => _feeders.GetValueOrDefault(name);
}

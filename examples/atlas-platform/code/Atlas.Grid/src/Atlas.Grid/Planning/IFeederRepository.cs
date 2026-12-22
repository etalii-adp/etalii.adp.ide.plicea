using Atlas.Grid.Network;

namespace Atlas.Grid.Planning;

/// <summary>The feeders the planning works with, wherever they are kept.</summary>
public interface IFeederRepository
{
    IReadOnlyCollection<Feeder> All { get; }

    Feeder? Find(string name);
}

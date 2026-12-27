namespace Ferry.Harbour;

/// <summary>The ferries there are.</summary>
public sealed class Fleet
{
    private readonly Vessel[] _vessels =
    [
        new("Marigold", 2.10m, 0.30m, 240),
        new("Bluebell", 1.80m, 0.30m, 120),
        new("Old Hendrik", 1.40m, 0.40m, 60),
    ];

    public IReadOnlyList<Vessel> All => _vessels;

    public Vessel Find(string name) => _vessels.Single(one => one.Name == name);
}

namespace Ferry.Harbour;

/// <summary>The harbours as they are on the sea chart.</summary>
public sealed class ChartedHarbours : IHarbours
{
    private readonly Dictionary<string, Berth> _berths = new()
    {
        ["North Harbour"] = new("North Harbour", "Ferry quay", 1.60m),
        ["Gull Island"] = new("Gull Island", "Long jetty", 1.60m),
    };

    public Berth Find(string harbour) => _berths[harbour];
}

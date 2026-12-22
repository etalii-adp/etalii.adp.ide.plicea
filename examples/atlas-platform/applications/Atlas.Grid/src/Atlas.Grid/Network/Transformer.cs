namespace Atlas.Grid.Network;

/// <summary>A transformer of a substation: the voltages it joins and the power it is rated for.</summary>
public sealed record Transformer(string Name, VoltageLevel From, VoltageLevel To, double RatedKva) : IGridElement
{
    /// <summary>The current its low side carries at its full rating, in amperes.</summary>
    public double RatedAmps => RatedKva * 1000 / (Math.Sqrt(3) * (double)To);
}

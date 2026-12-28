namespace Ferry.Harbour;

/// <summary>A ferry: how deep it lies in the water, and how much water it wants to spare below that.</summary>
public sealed record Vessel(string Name, decimal Draught, decimal Spare, int Seats)
{
    public decimal Needs => Draught + Spare;
}

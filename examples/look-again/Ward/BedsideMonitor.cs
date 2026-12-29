namespace Ward;

/// <summary>The monitor beside the bed, heard over the radio of the ward.</summary>
public sealed class BedsideMonitor(IRadio radio) : IHeartMonitor
{
    public int BeatsPerMinute => int.TryParse(radio.Listen("heart"), out var beats) ? beats : 0;
}

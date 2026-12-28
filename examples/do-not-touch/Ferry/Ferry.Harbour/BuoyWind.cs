namespace Ferry.Harbour;

/// <summary>Asks the wind of the buoy outside the harbour.</summary>
public sealed class BuoyWind(IGaugeLine line) : IWindReport
{
    public Task<int> KnotsAsync(string harbour, CancellationToken cancellation) =>
        line.AskAsync("WIND " + harbour, cancellation);
}

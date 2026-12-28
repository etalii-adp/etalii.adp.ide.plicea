using Ferry.Harbour;

namespace Ferry.Tests;

/// <summary>An instrument that always answers the same.</summary>
public sealed class FixedLine(int centimetres) : IGaugeLine
{
    public Task<int> AskAsync(string question, CancellationToken cancellation) => Task.FromResult(centimetres);
}

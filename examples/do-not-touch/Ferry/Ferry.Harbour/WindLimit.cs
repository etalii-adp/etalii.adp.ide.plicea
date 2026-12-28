namespace Ferry.Harbour;

/// <summary>Above this wind nobody leaves.</summary>
public sealed class WindLimit(IWindReport wind)
{
    private const int MostKnots = 40;

    public async Task<bool> MayLeaveAsync(string harbour, CancellationToken cancellation) =>
        await wind.KnotsAsync(harbour, cancellation) <= MostKnots;
}

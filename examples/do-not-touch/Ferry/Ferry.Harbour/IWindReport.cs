namespace Ferry.Harbour;

/// <summary>Says how hard it blows, in knots.</summary>
public interface IWindReport
{
    Task<int> KnotsAsync(string harbour, CancellationToken cancellation);
}

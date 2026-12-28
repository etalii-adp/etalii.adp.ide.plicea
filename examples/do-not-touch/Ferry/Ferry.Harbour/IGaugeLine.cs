namespace Ferry.Harbour;

/// <summary>The line to the instruments in a harbour. They answer in centimetres.</summary>
public interface IGaugeLine
{
    Task<int> AskAsync(string question, CancellationToken cancellation);
}

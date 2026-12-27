namespace Wheels.Frontend;

/// <summary>Says nothing, for a screen in a shop window.</summary>
public sealed class QuietNotices : INotices
{
    public IReadOnlyList<string> All => [];

    public void Say(string message)
    {
    }
}

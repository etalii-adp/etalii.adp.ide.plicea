namespace Wheels.Frontend;

/// <summary>Keeps the messages of one visit, to show them on the page.</summary>
public sealed class PageNotices : INotices
{
    private readonly List<string> _said = [];

    public IReadOnlyList<string> All => _said;

    public void Say(string message) => _said.Add(message);
}

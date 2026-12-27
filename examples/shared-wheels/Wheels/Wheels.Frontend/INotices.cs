namespace Wheels.Frontend;

/// <summary>What a page says to the neighbour who uses it.</summary>
public interface INotices
{
    IReadOnlyList<string> All { get; }

    void Say(string message);
}

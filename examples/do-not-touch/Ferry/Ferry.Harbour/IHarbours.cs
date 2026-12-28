namespace Ferry.Harbour;

/// <summary>Knows the berth a ferry uses in a harbour.</summary>
public interface IHarbours
{
    Berth Find(string harbour);
}

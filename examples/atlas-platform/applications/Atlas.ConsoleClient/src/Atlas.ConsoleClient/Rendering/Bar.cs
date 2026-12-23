namespace Atlas.ConsoleClient.Rendering;

/// <summary>A bar of a chart in text.</summary>
public static class Bar
{
    private const int Width = 40;

    /// <summary>The bar of a value, as long as it is of the most; nothing where there is nothing to compare with.</summary>
    public static string Of(double value, double most) =>
        most <= 0 ? "" : new string('#', (int)Math.Round(Math.Clamp(value / most, 0, 1) * Width));
}

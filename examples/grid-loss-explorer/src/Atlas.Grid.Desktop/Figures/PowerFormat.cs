using System.Globalization;

namespace Atlas.Grid.Desktop.Figures;

/// <summary>Writes a power as the calculator shows it.</summary>
internal static class PowerFormat
{
    public static string Text(double watts, PowerUnit unit) =>
        (watts / (int)unit).ToString(unit == PowerUnit.Watt ? "0" : "0.00", CultureInfo.CurrentCulture) + " " + SymbolOf(unit);

    private static string SymbolOf(PowerUnit unit) => unit == PowerUnit.Watt ? "W" : "kW";
}

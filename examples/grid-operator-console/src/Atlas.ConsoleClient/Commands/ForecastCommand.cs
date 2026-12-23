using Atlas.ConsoleClient.Rendering;
using Atlas.Platform.Forecasting;

namespace Atlas.ConsoleClient.Commands;

/// <summary>atlas forecast [--hours N]: the load that is expected in the hours ahead.</summary>
public sealed class ForecastCommand(LoadForecast forecast) : ICommand
{
    private const int MostHours = 168;

    public string Name => "forecast";
    public string Options => "[--hours N]";
    public string Help => "The load that is expected in the hours ahead";

    public Task RunAsync(CommandLine line, TextWriter output, CancellationToken cancellationToken)
    {
        var points = forecast.For(line.Number("hours", 24, MostHours));
        var most = points.Max(point => point.Megawatts);
        var table = new Table("Hour", "MW", "+/-", "");
        foreach (var point in points)
        {
            table.Add($"{point.At:ddd HH:mm}", $"{point.Megawatts:N1}", $"{point.Margin:N1}", Bar.Of(point.Megawatts, most));
        }

        table.WriteTo(output);
        return Task.CompletedTask;
    }
}

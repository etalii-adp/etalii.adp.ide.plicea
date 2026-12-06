using Atlas.ConsoleClient.Client;

namespace Atlas.ConsoleClient.Commands;

// atlas forecast [--hours N]: the load the Load forecast model expects for the hours ahead.
public sealed class ForecastCommand(AtlasClient client) : ICommand
{
    public string Name => "forecast";
    public string Help => "Shows the load forecast for the hours ahead";

    public async Task<int> RunAsync(string[] args, CancellationToken cancellationToken)
    {
        var hours = args is ["--hours", var value] ? int.Parse(value) : 24;
        var forecast = await client.GetForecastAsync(hours, cancellationToken);

        foreach (var point in forecast)
        {
            Console.WriteLine($"{point.At:ddd HH:mm}  {point.LoadMw,8:F1} MW  +/- {point.MarginMw:F1}");
        }

        return 0;
    }
}

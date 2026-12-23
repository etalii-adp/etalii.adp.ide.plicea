using Atlas.Platform.Forecasting;
using Atlas.Platform.Metering;
using Atlas.Platform.Outages;

namespace Atlas.ConsoleClient.Commands;

/// <summary>atlas overview: the state of the grid in a few lines.</summary>
public sealed class OverviewCommand(IOutageSource outages, IUsageSource usage, LoadForecast forecast) : ICommand
{
    public string Name => "overview";
    public string Options => "";
    public string Help => "The state of the grid in a few lines";

    public async Task RunAsync(CommandLine line, TextWriter output, CancellationToken cancellationToken)
    {
        var interrupted = await outages.GetOutagesAsync(cancellationToken);
        var households = await usage.GetUsageAsync(cancellationToken);
        var peak = forecast.For(24).MaxBy(point => point.Megawatts);

        await output.WriteLineAsync("Atlas grid");
        await output.WriteLineAsync($"  Outages     {interrupted.Count}, {interrupted.Sum(outage => outage.CustomerMinutes):N0} customer minutes");
        if (interrupted.MaxBy(outage => outage.CustomerMinutes) is { } worst)
        {
            await output.WriteLineAsync($"  Worst       {worst.Feeder}, {worst.Customers:N0} customers for {worst.Duration:h\\:mm} h");
        }

        await output.WriteLineAsync($"  Households  {households.Count}, {households.Sum(household => household.KilowattHours):N1} kWh");
        if (peak is not null)
        {
            await output.WriteLineAsync($"  Next peak   {peak.At:ddd HH:mm}, {peak.Megawatts:N1} MW +/- {peak.Margin:N1}");
        }

        await output.WriteLineAsync();
        await output.WriteLineAsync("atlas help lists the commands.");
    }
}

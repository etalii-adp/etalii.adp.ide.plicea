// The Grid Operator Console: the outages, the usage of the households and the load forecast of the Atlas grid, in a
// terminal. It runs on a sample of its own; with --live it asks the services of the Outage Dashboard and the Smart Meter Hub.
using Atlas.ConsoleClient;
using Atlas.ConsoleClient.Commands;
using Microsoft.Extensions.Configuration;

var settings = new ConfigurationBuilder()
    .SetBasePath(AppContext.BaseDirectory)
    .AddJsonFile("appsettings.json")
    .AddEnvironmentVariables("ATLAS_")
    .Build();

using var stopping = new CancellationTokenSource();
Console.CancelKeyPress += (_, pressed) =>
{
    pressed.Cancel = true;
    stopping.Cancel();
};

using var sources = DataSources.From(settings, live: args.Contains("--live"));
var runner = new CommandRunner(
    [
        new OverviewCommand(sources.Outages, sources.Usage, sources.Forecast),
        new OutagesCommand(sources.Outages),
        new UsageCommand(sources.Usage),
        new ForecastCommand(sources.Forecast),
    ],
    Console.Out,
    Console.Error);

return await runner.RunAsync([.. args.Where(arg => arg != "--live")], stopping.Token);

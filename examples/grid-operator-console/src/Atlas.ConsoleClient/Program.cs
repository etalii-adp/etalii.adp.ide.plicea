// The Grid Operator Console: the outages, the usage of the households and the load forecast of the Atlas grid, in a
// terminal. It runs on a sample of its own; with --live it asks the services of the Outage Dashboard and the Smart Meter Hub.
using Atlas.ConsoleClient;
using Atlas.ConsoleClient.Commands;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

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

await using var services = new ServiceCollection()
    .AddAtlasConsole(settings, live: args.Contains("--live"))
    .BuildServiceProvider();
var runner = services.GetRequiredService<CommandRunner>();

return await runner.RunAsync([.. args.Where(arg => arg != "--live")], stopping.Token);

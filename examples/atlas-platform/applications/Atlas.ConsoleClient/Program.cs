// The Atlas console client: the outages, a customer's usage and the load forecast of the Atlas Platform, from a terminal.
using Atlas.ConsoleClient.Client;
using Atlas.ConsoleClient.Commands;
using Microsoft.Extensions.Configuration;

var settings = new ConfigurationBuilder()
    .SetBasePath(AppContext.BaseDirectory)
    .AddJsonFile("appsettings.json")
    .AddEnvironmentVariables("ATLAS_")
    .Build();

using var client = new AtlasClient(new Uri(settings["BaseUrl"]!), settings["Token"]);
ICommand[] commands = [new OutagesCommand(client), new UsageCommand(client), new ForecastCommand(client)];

var command = commands.FirstOrDefault(c => c.Name == args.FirstOrDefault());
if (command is null)
{
    Console.WriteLine("Usage: atlas COMMAND [options]");
    foreach (var c in commands) Console.WriteLine($"  {c.Name,-10} {c.Help}");
    return 1;
}

return await command.RunAsync(args[1..], CancellationToken.None);

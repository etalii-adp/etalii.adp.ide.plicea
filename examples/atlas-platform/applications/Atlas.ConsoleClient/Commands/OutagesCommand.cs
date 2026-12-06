using Atlas.ConsoleClient.Client;

namespace Atlas.ConsoleClient.Commands;

// atlas outages [--region NAME]: the outages that are open now, the largest first.
public sealed class OutagesCommand(AtlasClient client) : ICommand
{
    public string Name => "outages";
    public string Help => "Lists the open outages, the largest first";

    public async Task<int> RunAsync(string[] args, CancellationToken cancellationToken)
    {
        var region = args is ["--region", var name] ? name : null;
        var outages = await client.GetOutagesAsync(region, cancellationToken);

        Console.WriteLine("Feeder      Postcode    Homes  Reported          Cause");
        foreach (var o in outages.OrderByDescending(o => o.HomesAffected))
        {
            Console.WriteLine($"{o.Feeder,-12}{o.Postcode,-10}{o.HomesAffected,7}  {o.ReportedAt:yyyy-MM-dd HH:mm}  {o.Cause}");
        }

        return 0;
    }
}

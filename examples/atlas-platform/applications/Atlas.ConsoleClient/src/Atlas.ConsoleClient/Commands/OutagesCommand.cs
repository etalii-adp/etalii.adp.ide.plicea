using Atlas.ConsoleClient.Rendering;
using Atlas.Platform.Outages;

namespace Atlas.ConsoleClient.Commands;

/// <summary>atlas outages [--region NAME]: the outages, those that cost the most first.</summary>
public sealed class OutagesCommand(IOutageSource source) : ICommand
{
    public string Name => "outages";
    public string Options => "[--region NAME]";
    public string Help => "The outages, those that cost the most first";

    public async Task RunAsync(CommandLine line, TextWriter output, CancellationToken cancellationToken)
    {
        var region = line.Text("region");
        var outages = (await source.GetOutagesAsync(cancellationToken))
            .Where(outage => region is null || outage.Region.Contains(region, StringComparison.OrdinalIgnoreCase))
            .OrderByDescending(outage => outage.CustomerMinutes)
            .ToList();
        if (outages.Count == 0)
        {
            await output.WriteLineAsync(region is null ? "There are no outages." : $"There are no outages in {region}.");
            return;
        }

        var table = new Table("Feeder", "Region", "Began", "Lasted", "Customers", "Cause");
        foreach (var outage in outages)
        {
            table.Add(
                outage.Feeder,
                outage.Region,
                $"{outage.Began:yyyy-MM-dd HH:mm}",
                $"{outage.Duration:h\\:mm}",
                $"{outage.Customers:N0}",
                outage.Cause.ToString());
        }

        table.WriteTo(output);
    }
}

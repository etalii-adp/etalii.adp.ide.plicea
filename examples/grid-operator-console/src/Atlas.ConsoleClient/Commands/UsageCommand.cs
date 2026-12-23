using Atlas.ConsoleClient.Rendering;
using Atlas.Platform.Metering;

namespace Atlas.ConsoleClient.Commands;

/// <summary>atlas usage [HOUSEHOLD]: what the households used, or one of them.</summary>
public sealed class UsageCommand(IUsageSource source) : ICommand
{
    public string Name => "usage";
    public string Options => "[HOUSEHOLD]";
    public string Help => "What the households used, the most first";

    public async Task RunAsync(CommandLine line, TextWriter output, CancellationToken cancellationToken)
    {
        var households = (await source.GetUsageAsync(cancellationToken))
            .Where(usage => line.Word is null || usage.Household == line.Word)
            .OrderByDescending(usage => usage.WattHours)
            .ToList();
        if (households.Count == 0)
        {
            await output.WriteLineAsync(line.Word is null ? "There are no readings." : $"There is no household {line.Word}.");
            return;
        }

        var most = households[0].KilowattHours;
        var table = new Table("Household", "Readings", "kWh", "");
        foreach (var usage in households)
        {
            table.Add(usage.Household, $"{usage.Readings}", $"{usage.KilowattHours:N1}", Bar.Of(usage.KilowattHours, most));
        }

        table.WriteTo(output);
    }
}

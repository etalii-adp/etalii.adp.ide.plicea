using Atlas.ConsoleClient.Client;

namespace Atlas.ConsoleClient.Commands;

// atlas usage CUSTOMER [--month yyyy-MM]: what a customer used in a month, day by day.
public sealed class UsageCommand(AtlasClient client) : ICommand
{
    public string Name => "usage";
    public string Help => "Shows what a customer used in a month";

    public async Task<int> RunAsync(string[] args, CancellationToken cancellationToken)
    {
        if (args.Length == 0)
        {
            Console.Error.WriteLine("usage: a customer number is required");
            return 2;
        }

        var month = args is [_, "--month", var value]
            ? DateOnly.ParseExact(value + "-01", "yyyy-MM-dd")
            : DateOnly.FromDateTime(DateTime.Today);
        var usage = await client.GetUsageAsync(args[0], month, cancellationToken);

        foreach (var day in usage.Days)
        {
            var bar = new string('#', (int)(day.Kwh / usage.PeakKwh * 40));
            Console.WriteLine($"{day.Date:ddd dd}  {day.Kwh,7:F1} kWh  {bar}");
        }

        Console.WriteLine($"Total {usage.TotalKwh:F1} kWh on the {usage.Tariff} tariff");
        return 0;
    }
}

namespace Atlas.ConsoleClient.Client;

// What a customer used in a month. Its fields are those of the API schema Usage summary.
public sealed record UsageSummary(string CustomerNumber, string Tariff, decimal TotalKwh, decimal PeakKwh, IReadOnlyList<DailyUsage> Days);

public sealed record DailyUsage(DateOnly Date, decimal Kwh);

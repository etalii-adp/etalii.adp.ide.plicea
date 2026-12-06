namespace Atlas.ConsoleClient.Client;

// An outage as the API reports it. Its fields are those of the API schema Outage report.
public sealed record OutageReport(string Feeder, string Postcode, int HomesAffected, DateTimeOffset ReportedAt, string Cause);

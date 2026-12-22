using Atlas.Platform.Outages;

namespace Atlas.ConsoleClient.Tests.Outages;

public class OutageTests
{
    [Fact]
    public void An_outage_costs_its_customers_times_its_minutes()
    {
        var began = new DateTimeOffset(2026, 11, 3, 6, 0, 0, TimeSpan.Zero);
        var outage = new Outage("OUT-1", "Harbour 1", "Utrecht West", began, began.AddMinutes(90), 200, OutageCause.Weather);
        Assert.Equal(18_000, outage.CustomerMinutes);
    }
}

using Atlas.Platform.Forecasting;
using Atlas.Platform.Metering;
using Atlas.Platform.Outages;
using Microsoft.Extensions.Configuration;

namespace Atlas.ConsoleClient;

/// <summary>What the commands read: the sample, or the running services whose addresses the settings say.</summary>
public sealed class DataSources : IDisposable
{
    private readonly IReadOnlyList<HttpClient> _clients;

    private DataSources(IOutageSource outages, IUsageSource usage, params IReadOnlyList<HttpClient> clients)
    {
        Outages = outages;
        Usage = usage;
        _clients = clients;
    }

    public IOutageSource Outages { get; }
    public IUsageSource Usage { get; }
    public LoadForecast Forecast { get; } = new(SampleLoad.Week);

    public static DataSources From(IConfiguration settings, bool live)
    {
        if (!live)
        {
            return new DataSources(new SampleOutageSource(), new SampleUsageSource());
        }

        var outages = ClientOf(settings, "Outages");
        var meters = ClientOf(settings, "Meters");
        return new DataSources(new HttpOutageSource(outages), new HttpUsageSource(meters), outages, meters);
    }

    public void Dispose()
    {
        foreach (var client in _clients)
        {
            client.Dispose();
        }
    }

    private static HttpClient ClientOf(IConfiguration settings, string service)
    {
        var address = settings[$"Services:{service}"]
            ?? throw new InvalidOperationException($"appsettings.json says no address of the service {service}.");
        return new HttpClient { BaseAddress = new Uri(address), Timeout = TimeSpan.FromSeconds(10) };
    }
}

using Atlas.ConsoleClient.Commands;
using Atlas.ConsoleClient.Journals;
using Atlas.Platform.Forecasting;
using Atlas.Platform.Metering;
using Atlas.Platform.Outages;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace Atlas.ConsoleClient;

/// <summary>What the console is made of: its commands, what they read, and where it keeps what was asked of it.</summary>
public static class Composition
{
    public static IServiceCollection AddAtlasConsole(this IServiceCollection services, IConfiguration settings, bool live)
    {
        services.AddSingleton(TimeProvider.System);
        services.AddSingleton(new LoadForecast(SampleLoad.Week));

        // the running services whose addresses the settings say, or the sample
        if (live)
        {
            services.AddHttpClient<IOutageSource, HttpOutageSource>(client => Reach(client, settings, "Outages"));
            services.AddHttpClient<IUsageSource, HttpUsageSource>(client => Reach(client, settings, "Meters"));
        }
        else
        {
            services.AddSingleton<IOutageSource, SampleOutageSource>();
            services.AddSingleton<IUsageSource, SampleUsageSource>();
        }

        switch (settings["Journal"])
        {
            case "file":
                services.AddSingleton<IJournal, FileJournal>();
                break;
            default:
                services.AddSingleton<IJournal, NoJournal>();
                break;
        }

        // the first one is the command that runs where none was typed
        services.AddTransient<ICommand, OverviewCommand>();
        services.AddTransient<ICommand, OutagesCommand>();
        services.AddTransient<ICommand, UsageCommand>();
        services.AddTransient<ICommand, ForecastCommand>();
        services.AddTransient(provider => new CommandRunner([.. provider.GetServices<ICommand>()], Console.Out, Console.Error)
        {
            Journal = provider.GetRequiredService<IJournal>(),
        });
        return services;
    }

    private static void Reach(HttpClient client, IConfiguration settings, string service)
    {
        var address = settings[$"Services:{service}"]
            ?? throw new InvalidOperationException($"appsettings.json says no address of the service {service}.");
        client.BaseAddress = new Uri(address);
        client.Timeout = TimeSpan.FromSeconds(10);
    }
}

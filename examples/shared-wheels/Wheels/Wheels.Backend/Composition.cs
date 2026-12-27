using Microsoft.Data.Sqlite;
using Wheels.Shared;

namespace Wheels.Backend;

/// <summary>Everything the backend is put together from.</summary>
public static class Composition
{
    public static IServiceCollection AddBackend(this IServiceCollection services, IConfiguration settings, IHostEnvironment environment)
    {
        services.AddGrpc();
        services.AddGrpcReflection();
        services.AddSingleton(TimeProvider.System);

        switch (settings["Storage"])
        {
            case "sqlite":
                services.AddScoped(_ => new SqliteConnection(settings["Database"]));
                services.AddScoped<IBikeStore, SqliteBikeStore>();
                break;
            default:
                services.AddSingleton<IBikeStore, MemoryBikeStore>();
                break;
        }

        if (settings["Pricing"] == "free")
        {
            services.AddSingleton<IPricing, FreeForNeighbours>();
        }
        else
        {
            services.AddSingleton<IPricing, PricePerHour>();
        }

        if (settings["Notices"] == "mail")
        {
            services.AddHttpClient<INotifier, MailNotifier>();
        }
        else
        {
            services.AddSingleton<INotifier, LogNotifier>();
        }

        if (environment.IsDevelopment() && settings["Locks"] == "simulated")
        {
            services.AddSingleton<IBikeLock, SimulatedLock>();
        }
        else
        {
            services.AddSingleton<IBikeLock, RadioLock>();
        }

        services.AddScoped<IWheels, BookingDesk>();
        services.AddScoped<LockKeeper>();
        services.AddHostedService<ReturnReminder>();
        return services;
    }
}

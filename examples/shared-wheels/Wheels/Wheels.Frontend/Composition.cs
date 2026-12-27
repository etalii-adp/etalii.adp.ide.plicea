using Wheels.Shared;
using Wheels.Shared.Grpc;

namespace Wheels.Frontend;

/// <summary>Everything the frontend is put together from.</summary>
public static class Composition
{
    public static IServiceCollection AddFrontend(this IServiceCollection services, IConfiguration settings)
    {
        services.AddRazorComponents();
        services.AddMemoryCache();
        services.AddSingleton(TimeProvider.System);

        switch (settings["Transport"])
        {
            case "rest":
                services.AddHttpClient<IWheels, RestWheels>(http => http.BaseAddress = new Uri(settings["Backend"]!));
                break;
            case "grpc":
                services.AddGrpcClient<WheelsService.WheelsServiceClient>(options => options.Address = new Uri(settings["Backend"]!));
                services.AddScoped<IWheels, GrpcWheels>();
                break;
            default:
                services.AddSingleton<IWheels, DemoWheels>();
                break;
        }

        if (settings["Shelf"] == "cached" && settings["Transport"] != "demo")
        {
            services.AddScoped<IShelf, CachedShelf>();
        }
        else
        {
            services.AddScoped<IShelf, LiveShelf>();
        }

        if (settings["Notices"] == "quiet")
        {
            services.AddScoped<INotices, QuietNotices>();
        }
        else
        {
            services.AddScoped<INotices, PageNotices>();
        }

        services.AddScoped<BookingForm>();
        return services;
    }
}

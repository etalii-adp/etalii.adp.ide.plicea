using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Hosting.Internal;
using Wheels.Shared;
using Xunit;

namespace Wheels.Backend.Tests;

/// <summary>The backend as it runs for the street: with a database, put together by its own composition.</summary>
public sealed class DatabaseTests : IDisposable
{
    private readonly string _file = Path.Combine(Path.GetTempPath(), $"wheels-{Guid.NewGuid():n}.db");
    private readonly Told _told = new();

    [Fact]
    public async Task A_booking_survives_a_restart()
    {
        await using (var before = Start())
        {
            Assert.Null(await BookAsync(before, "Mila"));
        }

        await using var after = Start();
        Assert.Equal("Big Blue is taken at that time", await BookAsync(after, "Noor"));
    }

    [Fact]
    public async Task A_neighbour_is_told_to_bring_the_bike_back()
    {
        await using var backend = Start();
        await BookAsync(backend, "Mila");

        await backend.GetServices<IHostedService>().OfType<ReturnReminder>().Single().RemindAsync(CancellationToken.None);

        Assert.Equal("Mila: Time to bring the bike back", _told.Messages.Last());
    }

    public void Dispose() => File.Delete(_file);

    private ServiceProvider Start()
    {
        var settings = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?> { ["Storage"] = "sqlite", ["Database"] = $"Data Source={_file};Pooling=False" })
            .Build();
        return new ServiceCollection()
            .AddLogging()
            .AddBackend(settings, new HostingEnvironment { EnvironmentName = "Production" })
            .AddSingleton<INotifier>(_told)
            .AddSingleton<TimeProvider>(new Noon())
            .BuildServiceProvider(validateScopes: true);
    }

    private static async Task<string?> BookAsync(ServiceProvider backend, string neighbour)
    {
        await using var scope = backend.CreateAsyncScope();
        var request = new BookingRequest("big-blue", neighbour, Noon.Now, Noon.Now.AddSeconds(30));
        return (await scope.ServiceProvider.GetRequiredService<IWheels>().BookAsync(request, CancellationToken.None)).Refused;
    }
}

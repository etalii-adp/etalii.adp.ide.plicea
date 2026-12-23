using Atlas.ConsoleClient.Commands;
using Atlas.Platform;
using Atlas.Platform.Forecasting;
using Atlas.Platform.Metering;
using Atlas.Platform.Outages;

namespace Atlas.ConsoleClient.Tests.Commands;

public class CommandRunnerTests
{
    private readonly StringWriter _output = new();
    private readonly StringWriter _errors = new();

    [Fact]
    public async Task Without_a_command_the_overview_is_shown()
    {
        Assert.Equal(CommandRunner.Done, await RunAsync(new SampleOutageSource()));
        Assert.Contains("Worst       Lage Weide 4", _output.ToString());
    }

    [Fact]
    public async Task The_outages_of_a_region_are_shown_alone()
    {
        Assert.Equal(CommandRunner.Done, await RunAsync(new SampleOutageSource(), "outages", "--region", "north"));
        Assert.Contains("Overvecht 2", _output.ToString());
        Assert.DoesNotContain("Rijnsweerd 1", _output.ToString());
    }

    [Fact]
    public async Task The_outage_that_cost_the_most_comes_first()
    {
        await RunAsync(new SampleOutageSource(), "outages");
        Assert.Contains("2026-11-17", _output.ToString().Split('\n')[1]);
    }

    [Fact]
    public async Task The_household_that_used_the_most_comes_first()
    {
        await RunAsync(new SampleOutageSource(), "usage");
        Assert.StartsWith("canal-side-12", _output.ToString().Split('\n')[1]);
    }

    [Fact]
    public async Task An_unknown_command_is_answered_with_the_help()
    {
        Assert.Equal(CommandRunner.Misused, await RunAsync(new SampleOutageSource(), "prices"));
        Assert.Contains("There is no command prices.", _errors.ToString());
        Assert.Contains("forecast", _errors.ToString());
    }

    [Fact]
    public async Task A_service_that_does_not_answer_is_said_in_words()
    {
        Assert.Equal(CommandRunner.Failed, await RunAsync(new SilentOutageSource(), "outages"));
        Assert.Contains("leave out --live", _errors.ToString());
    }

    private Task<int> RunAsync(IOutageSource outages, params string[] args)
    {
        var usage = new SampleUsageSource();
        var forecast = new LoadForecast(SampleLoad.Week);
        var runner = new CommandRunner(
            [
                new OverviewCommand(outages, usage, forecast),
                new OutagesCommand(outages),
                new UsageCommand(usage),
                new ForecastCommand(forecast),
            ],
            _output,
            _errors);
        return runner.RunAsync(args, CancellationToken.None);
    }

    private sealed class SilentOutageSource : IOutageSource
    {
        public Task<IReadOnlyList<Outage>> GetOutagesAsync(CancellationToken cancellationToken) =>
            throw new PlatformException("The service does not answer.", new HttpRequestException());
    }
}

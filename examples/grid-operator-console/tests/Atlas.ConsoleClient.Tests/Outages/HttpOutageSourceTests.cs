using System.Net;
using Atlas.Platform;
using Atlas.Platform.Outages;

namespace Atlas.ConsoleClient.Tests.Outages;

public class HttpOutageSourceTests
{
    private const string Answer = """
        [{ "id": "OUT-1", "feeder": "Harbour 1", "region": "Utrecht West", "began": "2026-11-03T06:12:00Z",
           "ended": "2026-11-03T07:40:00Z", "customers": 1240, "cause": "equipment" }]
        """;

    [Fact]
    public async Task What_the_service_answers_is_read()
    {
        using var http = ClientThatGets(HttpStatusCode.OK, Answer);
        var outage = Assert.Single(await new HttpOutageSource(http).GetOutagesAsync(CancellationToken.None));
        Assert.Equal(OutageCause.Equipment, outage.Cause);
        Assert.Equal(TimeSpan.FromMinutes(88), outage.Duration);
    }

    [Theory]
    [InlineData(HttpStatusCode.InternalServerError, "[]")]
    [InlineData(HttpStatusCode.OK, "<html>")]
    public async Task An_answer_that_cannot_be_read_says_where_it_came_from(HttpStatusCode status, string body)
    {
        using var http = ClientThatGets(status, body);
        var problem = await Assert.ThrowsAsync<PlatformException>(
            () => new HttpOutageSource(http).GetOutagesAsync(CancellationToken.None));
        Assert.Contains("http://outages.test/api/outages", problem.Message);
    }

    private static HttpClient ClientThatGets(HttpStatusCode status, string body) =>
        new(new FixedAnswer(status, body)) { BaseAddress = new Uri("http://outages.test/") };

    private sealed class FixedAnswer(HttpStatusCode status, string body) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken) =>
            Task.FromResult(new HttpResponseMessage(status) { Content = new StringContent(body) });
    }
}

using System.Net.Http.Headers;
using System.Net.Http.Json;

namespace Atlas.ConsoleClient.Client;

// Talks to the API of the Atlas Platform. What it returns follows the API schemas of the solution.
public sealed class AtlasClient : IDisposable
{
    private readonly HttpClient _http;

    public AtlasClient(Uri baseUrl, string? token)
    {
        _http = new HttpClient { BaseAddress = baseUrl };
        if (token is not null) _http.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
    }

    public async Task<IReadOnlyList<OutageReport>> GetOutagesAsync(string? region, CancellationToken cancellationToken)
    {
        var url = region is null ? "outages" : "outages?region=" + Uri.EscapeDataString(region);
        return await _http.GetFromJsonAsync<List<OutageReport>>(url, cancellationToken) ?? [];
    }

    public async Task<UsageSummary> GetUsageAsync(string customerNumber, DateOnly month, CancellationToken cancellationToken)
    {
        var url = $"customers/{Uri.EscapeDataString(customerNumber)}/usage?month={month:yyyy-MM}";
        var usage = await _http.GetFromJsonAsync<UsageSummary>(url, cancellationToken);
        return usage ?? throw new InvalidOperationException($"There is no usage for customer {customerNumber}");
    }

    public async Task<IReadOnlyList<ForecastPoint>> GetForecastAsync(int hours, CancellationToken cancellationToken)
    {
        return await _http.GetFromJsonAsync<List<ForecastPoint>>($"forecast/load?hours={hours}", cancellationToken) ?? [];
    }

    public void Dispose() => _http.Dispose();
}

using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace Atlas.Platform;

/// <summary>Reads the JSON the services of the platform answer with.</summary>
internal static class PlatformJson
{
    private static readonly JsonSerializerOptions _options = new(JsonSerializerDefaults.Web)
    {
        Converters = { new JsonStringEnumConverter() },
    };

    public static async Task<IReadOnlyList<T>> GetListAsync<T>(HttpClient http, string path, CancellationToken cancellationToken)
    {
        try
        {
            return await http.GetFromJsonAsync<List<T>>(path, _options, cancellationToken) ?? [];
        }
        catch (Exception problem) when (problem is HttpRequestException or JsonException)
        {
            throw new PlatformException($"{http.BaseAddress}{path} gave no answer that can be read: {problem.Message}", problem);
        }
    }
}

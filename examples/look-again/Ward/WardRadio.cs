using System.Collections.Concurrent;

namespace Ward;

/// <summary>Keeps the last thing said on each channel.</summary>
public sealed class WardRadio : IRadio
{
    private readonly ConcurrentDictionary<string, string> _said = new();

    public string Listen(string channel) => _said.GetValueOrDefault(channel, "");

    public void Say(string channel, string text) => _said[channel] = text;
}

namespace Atlas.ConsoleClient.Commands;

/// <summary>What was typed after the name of a command: options with a value, as --region, and words.</summary>
public sealed class CommandLine
{
    private readonly Dictionary<string, string> _options = [];
    private readonly List<string> _words = [];

    private CommandLine()
    {
    }

    public string? Word => _words.FirstOrDefault();

    public static CommandLine Parse(IReadOnlyList<string> args)
    {
        var line = new CommandLine();
        for (var at = 0; at < args.Count; at++)
        {
            if (!args[at].StartsWith("--", StringComparison.Ordinal))
            {
                line._words.Add(args[at]);
            }
            else if (at + 1 < args.Count)
            {
                line._options[args[at][2..]] = args[++at];
            }
            else
            {
                throw new FormatException($"{args[at]} needs a value.");
            }
        }

        return line;
    }

    public string? Text(string option) => _options.GetValueOrDefault(option);

    /// <summary>The whole number an option says, or the one it is without the option.</summary>
    public int Number(string option, int otherwise, int most)
    {
        if (Text(option) is not { } text)
        {
            return otherwise;
        }

        return int.TryParse(text, out var number) && number >= 1 && number <= most
            ? number
            : throw new FormatException($"--{option} is a number from 1 to {most}, not {text}.");
    }
}

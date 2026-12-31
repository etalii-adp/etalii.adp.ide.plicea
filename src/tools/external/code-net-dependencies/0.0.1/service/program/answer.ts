/* The start of the C# program (analyzer.ts), and the shapes of the JSON it writes. */
export const ANSWER = String.raw`// Reads how a C# program is composed, with Roslyn, and writes it as JSON: which types take which others, what is
// registered for a service, for how long and under which condition, and what could not be read.
// It compiles nothing to disk, runs nothing of the program and reaches no network.
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Runtime.CompilerServices;
using System.Runtime.Loader;
using System.Text;
using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;
using System.Xml.Linq;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace Plicea.Dependencies;

public static class Program
{
    private static string _compiler = "";

    // analyzer <folder of the compiler> <folder of dotnet> <root> <item>
    public static int Main(string[] args)
    {
        _compiler = args[0];
        AssemblyLoadContext.Default.Resolving += Resolve;
        Console.OutputEncoding = new UTF8Encoding(false);
        return Run(args[1], args[2], args[3]);
    }

    private static Assembly? Resolve(AssemblyLoadContext context, AssemblyName name)
    {
        var path = Path.Combine(_compiler, name.Name + ".dll");
        return File.Exists(path) ? context.LoadFromAssemblyPath(path) : null;
    }

    [MethodImpl(MethodImplOptions.NoInlining)]
    private static int Run(string dotnet, string root, string item)
    {
        var answer = new Reader(new Sources(dotnet, root, item)).Read();
        var options = new JsonSerializerOptions
        {
            PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
            DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingDefault,
            Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping,
        };
        Console.Out.Write(JsonSerializer.Serialize(answer, options));
        return 0;
    }
}

public sealed class Answer
{
    public List<TypeRead> Types { get; } = [];
    public List<Registration> Registrations { get; } = [];
    public List<Root> Roots { get; } = [];
    public List<Switch> Switches { get; } = [];
    public List<Note> Notes { get; } = [];
    public int Files { get; set; }
}

public sealed class TypeRead
{
    public string Name { get; set; } = "";
    public string Label { get; set; } = "";
    public string Form { get; set; } = "";
    public string? File { get; set; }
    public int Line { get; set; }
    public List<Take> Takes { get; } = [];
}

public sealed class Take
{
    public string Name { get; set; } = "";
    public string Type { get; set; } = "";
    public string? Open { get; set; }
    public string By { get; set; } = "constructor";
    public string? Key { get; set; }
    public bool Many { get; set; }
    public bool Optional { get; set; }
    public bool Value { get; set; }
    public bool Given { get; set; }
    public int Line { get; set; }
    public List<Condition>? When { get; set; }
}

public sealed class Given
{
    public string? Service { get; set; }
    public string? Key { get; set; }
    public string? Type { get; set; }
}

public sealed class Registration
{
    public string Service { get; set; } = "";
    public string? Key { get; set; }
    public string? Type { get; set; }
    public string Life { get; set; } = "unknown";
    public string How { get; set; } = "type";
    public string? Same { get; set; }
    public bool Try { get; set; }
    public bool Replaces { get; set; }
    public bool Unsure { get; set; }
    public Dictionary<string, Given>? Gives { get; set; }
    public List<Condition>? When { get; set; }
    public string? File { get; set; }
    public int Line { get; set; }
    public string Code { get; set; } = "";
}

public sealed class Root
{
    public string Type { get; set; } = "";
    public string Note { get; set; } = "";
    public List<Condition>? When { get; set; }
}

public sealed class Switch
{
    public string Id { get; set; } = "";
    public string Label { get; set; } = "";
    public string Code { get; set; } = "";
    public List<SwitchValue> Values { get; } = [];
    public string? File { get; set; }
    public int Line { get; set; }
}

public sealed class SwitchValue
{
    public string Id { get; set; } = "";
    public string Label { get; set; } = "";
}

// some values of a switch; or, where Any is there, nothing but that: any of several ways, each of conditions that hold
// together
public sealed class Condition
{
    public string Switch { get; set; } = null!;
    public List<string> Values { get; set; } = null!;
    public List<List<Condition>>? Any { get; set; }
    [JsonIgnore]
    public bool Not { get; set; }

    public static List<Condition> Flat(IEnumerable<Condition>? conditions) =>
        (conditions ?? []).SelectMany(one => one.Any is null ? [one] : one.Any.SelectMany(Flat)).ToList();

    public static string Key(IEnumerable<Condition>? conditions) =>
        string.Join("&", (conditions ?? []).Select(one => one.Any is null ? one.Switch + one.Not + string.Join("|", one.Values) : "(" + string.Join(" or ", one.Any.Select(Key)) + ")"));
}

public sealed class Note
{
    public string Message { get; set; } = "";
    public string? File { get; set; }
    public int Line { get; set; }
    public bool Outside { get; set; }
}
`;

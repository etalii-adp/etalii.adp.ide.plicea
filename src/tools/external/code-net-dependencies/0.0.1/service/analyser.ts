/* The reader of C# (reader.ts), as the C# program it is: it reads the source with Roslyn and writes what it found as the
   JSON of an Analysis (library-dependencies, analysis.ts). It is compiled by the .NET SDK of the person who uses it.
   It follows the methods that put a program together, from its first or from those that take a collection of services:
   those of Microsoft's container and Autofac, and classes that are made by hand; an if, a switch or a choice between
   two values is a switch of the program only where it compares one expression with values it names. */
export const ANALYSER = String.raw`// Reads how a C# program is composed, with Roslyn, and writes it as JSON: which types take which others, what is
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

    // analyser <folder of the compiler> <folder of dotnet> <root> <item>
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

// The projects an item is of, each as the compiler sees it. An item is a folder, a project or a C# file: the projects
// are those at or below the folder, or else the nearest above it, with the projects they refer to.
public sealed class Sources
{
    private static readonly HashSet<string> _leftOut = new(StringComparer.OrdinalIgnoreCase) { "bin", "obj", "node_modules", "TestResults" };
    private readonly string _dotnet;
    private readonly string _root;
    private readonly Dictionary<string, CSharpCompilation> _made = new(StringComparer.OrdinalIgnoreCase);
    private readonly HashSet<string> _making = new(StringComparer.OrdinalIgnoreCase);

    public Sources(string dotnet, string root, string item)
    {
        _dotnet = dotnet;
        _root = Path.TrimEndingDirectorySeparator(Path.GetFullPath(root));
        var path = Path.TrimEndingDirectorySeparator(Path.GetFullPath(item));
        var isCode = path.EndsWith(".cs", StringComparison.OrdinalIgnoreCase);
        Folder = Directory.Exists(path) ? path : Path.GetDirectoryName(path)!;
        Own = isCode ? path : Folder;
        var projects = isCode ? [] : Below(Folder, "*.csproj").Where(one => !IsTest(one)).ToList();
        if (projects.Count == 0)
        {
            projects = Above(Folder);
        }
        if (projects.Count == 0)
        {
            Compilations.Add(Loose(isCode && !Directory.Exists(path) ? Folder : path));
        }
        foreach (var project in projects)
        {
            if (Compile(project) is { } made && !Compilations.Contains(made))
            {
                Compilations.Add(made);
            }
        }
        // what they refer to is read with them, after them
        foreach (var made in _made.Values.Where(one => !Compilations.Contains(one)).ToList())
        {
            Compilations.Add(made);
        }
    }

    public string Folder { get; }
    public string Own { get; }
    public List<CSharpCompilation> Compilations { get; } = [];
    public bool Unrestored { get; private set; }

    public bool IsOwn(string path) =>
        string.Equals(path, Own, StringComparison.OrdinalIgnoreCase)
        || path.StartsWith(Own + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase);

    // a path from the folder of the item, with forward slashes
    public string From(string path) => Path.GetRelativePath(Folder, path).Replace('\\', '/');

    private static IEnumerable<string> Below(string folder, string pattern)
    {
        foreach (var file in Directory.EnumerateFiles(folder, pattern).Order(StringComparer.Ordinal))
        {
            yield return file;
        }
        foreach (var under in Directory.EnumerateDirectories(folder).Order(StringComparer.Ordinal))
        {
            var info = new DirectoryInfo(under);
            if (_leftOut.Contains(info.Name) || info.Name.StartsWith('.') || info.LinkTarget is not null)
            {
                continue;
            }
            foreach (var file in Below(under, pattern))
            {
                yield return file;
            }
        }
    }

    private List<string> Above(string folder)
    {
        for (var at = new DirectoryInfo(folder); at is not null; at = at.Parent)
        {
            var found = Directory.GetFiles(at.FullName, "*.csproj").Order(StringComparer.Ordinal).ToList();
            if (found.Count > 0 || string.Equals(at.FullName, _root, StringComparison.OrdinalIgnoreCase))
            {
                return found;
            }
        }
        return [];
    }

    // a project of tests composes nothing of the program; it is read only where it is asked for itself
    private bool IsTest(string project) =>
        !string.Equals(Path.GetDirectoryName(project), Folder, StringComparison.OrdinalIgnoreCase)
        && Regex.IsMatch(File.ReadAllText(project), @"xunit|nunit|MSTest|Microsoft\.NET\.Test\.Sdk", RegexOptions.IgnoreCase);

    private CSharpCompilation Loose(string folder) =>
        Make("loose", Below(folder, "*.cs"), Framework("Microsoft.NETCore.App", null), Usings(false), []);

    private CSharpCompilation? Compile(string project)
    {
        if (_made.TryGetValue(project, out var made))
        {
            return made;
        }
        if (!File.Exists(project) || !_making.Add(project))
        {
            return null;
        }
        var xml = Document(project);
        var folder = Path.GetDirectoryName(project)!;
        var sdk = (string?)xml?.Root?.Attribute("Sdk") ?? "";
        var web = sdk.Contains("Web", StringComparison.OrdinalIgnoreCase) || Elements(xml, "FrameworkReference").Any(one => one.Contains("AspNetCore"));
        var target = Value(xml, "TargetFramework") ?? Value(xml, "TargetFrameworks")?.Split(';')[0];
        var references = Framework("Microsoft.NETCore.App", target);
        if (web)
        {
            references.AddRange(Framework("Microsoft.AspNetCore.App", target));
        }
        references.AddRange(Packages(folder, Elements(xml, "PackageReference").Count > 0));
        foreach (var other in Elements(xml, "ProjectReference"))
        {
            var path = Path.GetFullPath(Path.Combine(folder, other.Replace('\\', Path.DirectorySeparatorChar)));
            if (path.StartsWith(_root, StringComparison.OrdinalIgnoreCase) && Compile(path) is { } theirs)
            {
                references.Add(theirs.ToMetadataReference());
            }
        }
        var implicitUsings = (Value(xml, "ImplicitUsings") ?? Inherited(folder, "ImplicitUsings")) is { } said && said is "enable" or "true";
        var usings = implicitUsings ? Usings(web) : "";
        foreach (var one in Elements(xml, "Using"))
        {
            usings += $"global using {one};\n";
        }
        made = Make(Path.GetFileNameWithoutExtension(project), Below(folder, "*.cs"), references, usings, Defined(xml));
        _made[project] = made;
        return made;
    }

    private static CSharpCompilation Make(string name, IEnumerable<string> files, IEnumerable<MetadataReference> references, string usings, IEnumerable<string> defined)
    {
        var options = new CSharpParseOptions(LanguageVersion.Preview).WithPreprocessorSymbols(defined);
        var trees = files.Select(file => CSharpSyntaxTree.ParseText(File.ReadAllText(file), options, file)).ToList();
        if (usings.Length > 0)
        {
            trees.Add(CSharpSyntaxTree.ParseText(usings, options));
        }
        return CSharpCompilation.Create(name, trees, references, new CSharpCompilationOptions(OutputKind.ConsoleApplication, nullableContextOptions: NullableContextOptions.Enable, allowUnsafe: true));
    }

    private static IEnumerable<string> Defined(XDocument? xml) =>
        (Value(xml, "DefineConstants") ?? "").Split(';', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).Where(one => !one.StartsWith('$')).Append("DEBUG").Append("NET");

    private static string Usings(bool web)
    {
        var names = new List<string> { "System", "System.Collections.Generic", "System.IO", "System.Linq", "System.Net.Http", "System.Threading", "System.Threading.Tasks" };
        if (web)
        {
            names.AddRange(["System.Net.Http.Json", "Microsoft.AspNetCore.Builder", "Microsoft.AspNetCore.Hosting", "Microsoft.AspNetCore.Http", "Microsoft.AspNetCore.Routing", "Microsoft.Extensions.Configuration", "Microsoft.Extensions.DependencyInjection", "Microsoft.Extensions.Hosting", "Microsoft.Extensions.Logging"]);
        }
        return string.Concat(names.Select(one => $"global using global::{one};\n"));
    }

    private static XDocument? Document(string path)
    {
        try
        {
            return XDocument.Load(path);
        }
        catch (Exception)
        {
            return null;
        }
    }

    private static string? Value(XDocument? xml, string name) =>
        xml?.Descendants().FirstOrDefault(one => one.Name.LocalName == name)?.Value.Trim();

    private static List<string> Elements(XDocument? xml, string name) =>
        xml?.Descendants().Where(one => one.Name.LocalName == name).Select(one => (string?)one.Attribute("Include") ?? "").Where(one => one.Length > 0).ToList() ?? [];

    private string? Inherited(string folder, string name)
    {
        for (var at = new DirectoryInfo(folder); at is not null; at = at.Parent)
        {
            var path = Path.Combine(at.FullName, "Directory.Build.props");
            if (File.Exists(path))
            {
                return Value(Document(path), name);
            }
            if (string.Equals(at.FullName, _root, StringComparison.OrdinalIgnoreCase))
            {
                break;
            }
        }
        return null;
    }

    // the assemblies of a framework: its reference pack where the SDK has it, else the ones programs run on
    private List<MetadataReference> Framework(string name, string? target)
    {
        var version = Regex.Match(target ?? "", @"^net(\d+)\.").Groups[1].Value;
        var packs = Newest(Path.Combine(_dotnet, "packs", name + ".Ref"), version);
        var folder = packs is null ? null : Directory.EnumerateDirectories(Path.Combine(packs, "ref")).FirstOrDefault();
        folder ??= Newest(Path.Combine(_dotnet, "shared", name), version);
        return folder is null ? [] : Assemblies(Directory.EnumerateFiles(folder, "*.dll"));
    }

    private static string? Newest(string folder, string version)
    {
        if (!Directory.Exists(folder))
        {
            return null;
        }
        var all = Directory.EnumerateDirectories(folder)
            .Select(one => (one, at: Version.TryParse(Path.GetFileName(one).Split('-')[0], out var read) ? read : new Version(0, 0)))
            .OrderByDescending(one => one.at).ToList();
        return all.Where(one => one.at.Major.ToString() == version).Concat(all).Select(one => one.one).FirstOrDefault();
    }

    private static List<MetadataReference> Assemblies(IEnumerable<string> files)
    {
        var read = new List<MetadataReference>();
        foreach (var file in files)
        {
            try
            {
                AssemblyName.GetAssemblyName(file);
                read.Add(MetadataReference.CreateFromFile(file));
            }
            catch (Exception)
            {
                // a library that is no assembly of .NET
            }
        }
        return read;
    }

    // the packages of a project, as its last restore left them; a project that was never restored has none
    private List<MetadataReference> Packages(string folder, bool packaged)
    {
        var path = Path.Combine(folder, "obj", "project.assets.json");
        if (!File.Exists(path))
        {
            Unrestored |= packaged;
            return [];
        }
        try
        {
            using var read = JsonDocument.Parse(File.ReadAllText(path));
            var folders = read.RootElement.GetProperty("packageFolders").EnumerateObject().Select(one => one.Name).ToList();
            var libraries = read.RootElement.GetProperty("libraries");
            var found = new List<string>();
            var target = read.RootElement.GetProperty("targets").EnumerateObject().First().Value;
            foreach (var package in target.EnumerateObject())
            {
                if (package.Value.TryGetProperty("compile", out var compile) && libraries.GetProperty(package.Name).TryGetProperty("path", out var at))
                {
                    found.AddRange(compile.EnumerateObject().Where(one => one.Name.EndsWith(".dll")).SelectMany(one => folders.Select(top => Path.Combine(top, at.GetString()!, one.Name))).Where(File.Exists));
                }
            }
            return Assemblies(found);
        }
        catch (Exception)
        {
            Unrestored = true;
            return [];
        }
    }
}

// Where the walk through a composition is: under which conditions, what the parameters of the method were given, and
// whether it is in a loop, or in something whose condition cannot be read.
public sealed record Place(IReadOnlyList<Condition> When, IReadOnlyDictionary<ISymbol, ExpressionSyntax> Given, int Depth = 0, bool Loop = false, bool Often = false, bool Unsure = false, SyntaxNode? From = null)
{
    public static readonly Place Start = new([], new Dictionary<ISymbol, ExpressionSyntax>(SymbolEqualityComparer.Default));

    public Place Under(IReadOnlyList<Condition>? conditions) =>
        conditions is null ? this with { Unsure = true } : this with { When = [.. When, .. conditions] };
}

public sealed class Reader(Sources sources)
{
    private const int DeepestCall = 12;
    private static readonly SymbolDisplayFormat _full = new(
        globalNamespaceStyle: SymbolDisplayGlobalNamespaceStyle.Omitted,
        typeQualificationStyle: SymbolDisplayTypeQualificationStyle.NameAndContainingTypesAndNamespaces,
        genericsOptions: SymbolDisplayGenericsOptions.IncludeTypeParameters,
        miscellaneousOptions: SymbolDisplayMiscellaneousOptions.UseSpecialTypes);
    private static readonly SymbolDisplayFormat _short = new(
        genericsOptions: SymbolDisplayGenericsOptions.IncludeTypeParameters,
        miscellaneousOptions: SymbolDisplayMiscellaneousOptions.UseSpecialTypes);
    private static readonly Regex _adds = new("^(Try)?Add(Keyed)?(Singleton|Scoped|Transient)$");
    private static readonly Regex _describes = new("^(Keyed)?(Singleton|Scoped|Transient)$");
    private static readonly HashSet<string> _asks = ["GetRequiredService", "GetService", "GetServices", "GetRequiredKeyedService", "GetKeyedService", "Resolve", "ResolveKeyed", "ResolveNamed"];
    // what adds only services of the framework that no class of the program answers for
    private static readonly HashSet<string> _framework =
    [
        "AddLogging", "AddOptions", "Configure", "PostConfigure", "ConfigureOptions", "AddMvc", "AddRazorPages", "AddRazorComponents", "AddServerSideBlazor", "AddInteractiveServerComponents",
        "AddInteractiveWebAssemblyComponents", "AddEndpointsApiExplorer", "AddOpenApi", "AddSwaggerGen", "AddCors", "AddAuthentication", "AddAuthorization", "AddAuthorizationBuilder", "AddProblemDetails",
        "AddResponseCompression", "AddRouting", "AddHealthChecks", "AddHttpContextAccessor", "AddAntiforgery", "AddGrpc", "AddSignalR", "AddOutputCache", "AddResponseCaching", "AddMetrics", "AddMemoryCache", "AddDistributedMemoryCache", "AddHttpLogging",
    ];
    // what the host of a program answers for itself, where the program registers nothing of its own for it
    private static readonly HashSet<string> _host =
    [
        "ILogger", "ILoggerFactory", "IOptions", "IOptionsMonitor", "IOptionsSnapshot", "IConfiguration", "IConfigurationRoot", "IServiceProvider", "IServiceScopeFactory", "IServiceProviderIsService", "IComponentContext", "ILifetimeScope",
        "IHostApplicationLifetime", "IHostEnvironment", "IWebHostEnvironment", "IHostLifetime", "IHost", "IHttpClientFactory", "HttpClient", "IMemoryCache", "IDistributedCache", "IHttpContextAccessor", "NavigationManager", "IJSRuntime",
        "DbContextOptions", "IHubContext", "IStringLocalizer", "IMeterFactory", "ILocalStorageService", "IWebAssemblyHostEnvironment", "LinkGenerator", "RequestDelegate", "IAuthorizationService", "IDataProtectionProvider",
    ];
    private static readonly HashSet<string> _injects = ["Inject", "Import", "Dependency", "Autowired", "FromServices"];
    private static readonly HashSet<string> _lists = ["IEnumerable", "IReadOnlyList", "IReadOnlyCollection", "IList", "ICollection", "List", "ImmutableArray"];

    private readonly Answer _answer = new();
    private readonly Dictionary<string, INamedTypeSymbol> _seen = [];
    private readonly Dictionary<string, (Switch Of, List<string> Values)> _switches = [];
    private readonly HashSet<IMethodSymbol> _within = new(SymbolEqualityComparer.Default);
    private readonly List<Take> _asked = [];
    private readonly HashSet<string> _autowired = [];
    private readonly HashSet<string> _noted = [];
    private readonly List<(BaseObjectCreationExpressionSyntax Made, Place Place)> _handMade = [];
    private readonly HashSet<(string Type, string Property)> _byHand = [];
    private Dictionary<string, List<IMethodSymbol>>? _extending;
    private bool _controllers;
    private bool _onlyOwn;
    private Dictionary<string, int>? _calls;
    private (string? File, int Line)? _began;

    public Answer Read()
    {
        _answer.Files = sources.Compilations.Sum(one => one.SyntaxTrees.Count(tree => tree.FilePath.Length > 0));
        _onlyOwn = true;
        Compose();
        if (_answer.Registrations.Count == 0)
        {
            ByHand();
        }
        var focused = _answer.Registrations.Count == 0 && _asked.Count == 0;
        if (focused)
        {
            // nothing is composed in the item itself: its classes, in the composition of the projects it is of
            _onlyOwn = false;
            _handMade.Clear();
            Compose();
            if (_answer.Registrations.Count == 0)
            {
                ByHand();
            }
        }
        Roots(focused);
        Describe();
        Settle();
        if (sources.Unrestored && _answer.Registrations.Count > 0)
        {
            Say("The packages of the code were not restored, so what they hold is read by name alone: run dotnet restore.", null, false);
        }
        return _answer;
    }

    // ---- the composition ---------------------------------------------------------------------------------------------

    // walks every method that begins a composition: the program's first, and those that take a collection of services
    // and are called by none of the others
    private void Compose()
    {
        var starts = new List<(SyntaxNode Body, IMethodSymbol? Method)>();
        foreach (var tree in Trees())
        {
            var model = Model(tree);
            var root = tree.GetRoot();
            if (root.ChildNodes().OfType<GlobalStatementSyntax>().Any())
            {
                starts.Add((root, null));
            }
            foreach (var method in root.DescendantNodes().OfType<MethodDeclarationSyntax>())
            {
                if (Body(method) is { } body && model.GetDeclaredSymbol(method) is { } symbol && Begins(symbol))
                {
                    starts.Add((body, symbol));
                }
            }
        }
        var called = Called(starts.Select(one => one.Body));
        foreach (var (body, method) in starts)
        {
            if (method is not null && called.Contains(method.OriginalDefinition))
            {
                continue;
            }
            if (method is not null)
            {
                _within.Add(method);
            }
            Walk(body, Place.Start with { From = body });
            if (method is not null)
            {
                _within.Remove(method);
            }
        }
    }

    private IEnumerable<SyntaxTree> Trees() =>
        sources.Compilations.SelectMany(one => one.SyntaxTrees).Where(tree => tree.FilePath.Length > 0 && (!_onlyOwn || sources.IsOwn(tree.FilePath)));

    private static bool Begins(IMethodSymbol method) =>
        (method.Name == "Main" && method.IsStatic) || method.Parameters.Any(one => IsCollection(one.Type));

    private static bool IsCollection(ITypeSymbol? type) =>
        type?.Name is "IServiceCollection" or "ServiceCollection" or "ContainerBuilder" or "IHostApplicationBuilder" or "HostApplicationBuilder" or "WebApplicationBuilder";

    private HashSet<IMethodSymbol> Called(IEnumerable<SyntaxNode> bodies)
    {
        var called = new HashSet<IMethodSymbol>(SymbolEqualityComparer.Default);
        foreach (var body in bodies)
        {
            var model = Model(body.SyntaxTree);
            foreach (var call in body.DescendantNodes().OfType<InvocationExpressionSyntax>())
            {
                if (Method(model, call) is { } method)
                {
                    called.Add((method.ReducedFrom ?? method).OriginalDefinition);
                }
            }
        }
        return called;
    }

    private IMethodSymbol? Method(SemanticModel model, InvocationExpressionSyntax call)
    {
        var info = model.GetSymbolInfo(call);
        if ((info.Symbol ?? info.CandidateSymbols.FirstOrDefault()) is IMethodSymbol method)
        {
            return method;
        }
        // where the packages are not there the compiler cannot tell which method it is: the one of the code that has the
        // name and takes a collection of services is, where there is one alone
        return Called(call) is { } name && Extending().TryGetValue(name, out var found) && found.Count == 1 ? found[0] : null;
    }

    private Dictionary<string, List<IMethodSymbol>> Extending()
    {
        if (_extending is null)
        {
            _extending = [];
            foreach (var tree in sources.Compilations.SelectMany(one => one.SyntaxTrees))
            {
                foreach (var declared in tree.GetRoot().DescendantNodes().OfType<MethodDeclarationSyntax>())
                {
                    if (Model(tree).GetDeclaredSymbol(declared) is { IsExtensionMethod: true } method && IsCollection(method.Parameters[0].Type))
                    {
                        _extending.TryAdd(method.Name, []);
                        _extending[method.Name].Add(method);
                    }
                }
            }
        }
        return _extending;
    }

    private SemanticModel Model(SyntaxTree tree) =>
        sources.Compilations.First(one => one.ContainsSyntaxTree(tree)).GetSemanticModel(tree);

    private void Walk(SyntaxNode? node, Place place)
    {
        switch (node)
        {
            case null:
            case TypeDeclarationSyntax:
            case LocalFunctionStatementSyntax:
                return;
            case CompilationUnitSyntax unit:
                Statements(unit.Members.OfType<GlobalStatementSyntax>().Select(one => one.Statement), place);
                return;
            case BlockSyntax block:
                Statements(block.Statements, place);
                return;
            case IfStatementSyntax or SwitchStatementSyntax:
                Statements([(StatementSyntax)node], place);
                return;
            case ForEachStatementSyntax or ForStatementSyntax or WhileStatementSyntax or DoStatementSyntax:
                Children(node, place with { Loop = true });
                return;
            case CatchClauseSyntax:
                Children(node, place with { Unsure = true });
                return;
            case ConditionalExpressionSyntax either:
                Walk(either.Condition, place);
                Walk(either.WhenTrue, place.Under(Conditions(either.Condition, true, place)));
                Walk(either.WhenFalse, place.Under(Conditions(either.Condition, false, place)));
                return;
            case SwitchExpressionSyntax chosen:
                foreach (var (arm, under) in Arms(chosen, place))
                {
                    Walk(arm, under);
                }
                return;
            case InvocationExpressionSyntax call:
                Call(call, place);
                return;
            case BaseObjectCreationExpressionSyntax made:
                _handMade.Add((made, place));
                Children(node, place);
                return;
            default:
                Children(node, place);
                return;
        }
    }

    private void Children(SyntaxNode node, Place place)
    {
        foreach (var child in node.ChildNodes())
        {
            Walk(child, place);
        }
    }

    // statements one after another: what comes after an if that ends the method is reached only where it did not hold
    private void Statements(IEnumerable<StatementSyntax> statements, Place place)
    {
        foreach (var statement in statements)
        {
            switch (statement)
            {
                case IfStatementSyntax branch:
                    var held = Conditions(branch.Condition, true, place);
                    var not = Conditions(branch.Condition, false, place);
                    Walk(branch.Condition, place);
                    Walk(branch.Statement, place.Under(held));
                    Walk(branch.Else?.Statement, place.Under(not));
                    if (Ends(branch.Statement))
                    {
                        place = place.Under(not);
                    }
                    else if (branch.Else is { } other && Ends(other.Statement))
                    {
                        place = place.Under(held);
                    }
                    break;
                case SwitchStatementSyntax chosen:
                    place = Sections(chosen, place);
                    break;
                default:
                    Walk(statement, place);
                    break;
            }
        }
    }

    private Place Sections(SwitchStatementSyntax chosen, Place place)
    {
        Walk(chosen.Expression, place);
        if (chosen.Sections.SelectMany(one => one.Labels).Any(one => one is CasePatternSwitchLabelSyntax { WhenClause: not null }))
        {
            return Guarded(chosen, place);
        }
        var after = place;
        var before = new List<string>();
        foreach (var section in chosen.Sections)
        {
            var values = new List<string>();
            var other = false;
            var read = true;
            foreach (var label in section.Labels)
            {
                if (label is DefaultSwitchLabelSyntax)
                {
                    other = true;
                }
                else if (Constant(label is CaseSwitchLabelSyntax one ? one.Value : (label as CasePatternSwitchLabelSyntax)?.Pattern is ConstantPatternSyntax constant ? constant.Expression : null, place) is { } value)
                {
                    values.Add(value);
                }
                else
                {
                    read = false;
                }
            }
            var all = chosen.Sections.SelectMany(one => one.Labels).OfType<CaseSwitchLabelSyntax>().Select(one => Constant(one.Value, place)).OfType<string>().ToList();
            var under = read ? On(chosen.Expression, other ? all.Except(values).ToList() : values, other, place) : null;
            foreach (var statement in section.Statements)
            {
                Walk(statement, place.Under(under));
            }
            if (section.Statements.LastOrDefault() is { } last && Ends(last))
            {
                after = after.Under(read && !other ? On(chosen.Expression, values, true, place) : null);
            }
            before.AddRange(values);
        }
        return after;
    }

    // a switch with a case that has a when: the first case that fits is the one, and the default is what none of them is
    private Place Guarded(SwitchStatementSyntax chosen, Place place)
    {
        IReadOnlyList<Condition>? none = [];
        var holds = new Dictionary<SwitchSectionSyntax, IReadOnlyList<Condition>?>();
        foreach (var section in chosen.Sections)
        {
            var first = none;
            IReadOnlyList<Condition>? any = null;
            var read = true;
            foreach (var label in section.Labels.Where(one => one is not DefaultSwitchLabelSyntax))
            {
                var own = label switch
                {
                    CaseSwitchLabelSyntax one => Constant(one.Value, place) is { } value ? On(chosen.Expression, [value], false, place) : null,
                    CasePatternSwitchLabelSyntax one => Fits(chosen.Expression, one.Pattern, one.WhenClause, place),
                    _ => null,
                };
                read = read && own is not null;
                any = any is null ? own : Either(any, own);
                none = Both(none, Negated(own));
            }
            holds[section] = read ? Both(first, any) : null;
        }
        var after = place;
        foreach (var section in chosen.Sections)
        {
            var under = section.Labels.Any(one => one is DefaultSwitchLabelSyntax)
                ? chosen.Sections.Where(one => one != section).Aggregate((IReadOnlyList<Condition>?)[], (all, one) => Both(all, Negated(holds[one])))
                : holds[section];
            foreach (var statement in section.Statements)
            {
                Walk(statement, place.Under(under));
            }
            if (section.Statements.LastOrDefault() is { } last && Ends(last))
            {
                after = after.Under(Negated(under));
            }
        }
        return after;
    }

    // what holds where a subject fits the pattern of a case and its when
    private IReadOnlyList<Condition>? Fits(ExpressionSyntax subject, PatternSyntax pattern, WhenClauseSyntax? when, Place place)
    {
        var fits = pattern is DiscardPatternSyntax ? [] : Values(pattern, place) is { } values ? On(subject, values, false, place) : null;
        return when is null ? fits : Both(fits, Conditions(when.Condition, true, place));
    }

    private IEnumerable<(ExpressionSyntax Arm, Place Under)> Arms(SwitchExpressionSyntax chosen, Place place)
    {
        if (chosen.Arms.Any(one => one.WhenClause is not null))
        {
            IReadOnlyList<Condition>? none = [];
            foreach (var arm in chosen.Arms)
            {
                var own = Fits(chosen.GoverningExpression, arm.Pattern, arm.WhenClause, place);
                yield return (arm.Expression, place.Under(Both(none, own)));
                none = Both(none, Negated(own));
            }
            yield break;
        }
        var before = new List<string>();
        foreach (var arm in chosen.Arms)
        {
            if (Values(arm.Pattern, place) is { } values)
            {
                before.AddRange(values);
                yield return (arm.Expression, place.Under(On(chosen.GoverningExpression, values, false, place)));
            }
            else
            {
                yield return (arm.Expression, place.Under(arm.Pattern is DiscardPatternSyntax ? On(chosen.GoverningExpression, [.. before], true, place) : null));
            }
        }
    }

    private static bool Ends(StatementSyntax statement) => statement switch
    {
        ReturnStatementSyntax or ThrowStatementSyntax => true,
        BlockSyntax block => block.Statements.LastOrDefault() is { } last && Ends(last),
        IfStatementSyntax { Else: { } other } both => Ends(both.Statement) && Ends(other.Statement),
        _ => false,
    };

    // ---- the conditions ----------------------------------------------------------------------------------------------

    // what holds where an expression is true, or where it is not; nothing where that cannot be read from the code
    private IReadOnlyList<Condition>? Conditions(ExpressionSyntax expression, bool truth, Place place)
    {
        switch (expression)
        {
            case ParenthesizedExpressionSyntax inner:
                return Conditions(inner.Expression, truth, place);
            case PrefixUnaryExpressionSyntax negation when negation.IsKind(SyntaxKind.LogicalNotExpression):
                return Conditions(negation.Operand, !truth, place);
            case BinaryExpressionSyntax both when both.IsKind(truth ? SyntaxKind.LogicalAndExpression : SyntaxKind.LogicalOrExpression):
                return Both(Conditions(both.Left, truth, place), Conditions(both.Right, truth, place));
            case BinaryExpressionSyntax either when either.IsKind(truth ? SyntaxKind.LogicalOrExpression : SyntaxKind.LogicalAndExpression):
                return Either(Conditions(either.Left, truth, place), Conditions(either.Right, truth, place));
            case BinaryExpressionSyntax equal when equal.IsKind(SyntaxKind.EqualsExpression) || equal.IsKind(SyntaxKind.NotEqualsExpression):
                var same = equal.IsKind(SyntaxKind.EqualsExpression) == truth;
                return Constant(equal.Right, place) is { } right2 ? On(equal.Left, [right2], !same, place)
                    : Constant(equal.Left, place) is { } left2 ? On(equal.Right, [left2], !same, place)
                    : null;
            case IsPatternExpressionSyntax fits:
                var pattern = fits.Pattern;
                var holds = truth;
                while (pattern is UnaryPatternSyntax { RawKind: (int)SyntaxKind.NotPattern } negated)
                {
                    pattern = negated.Pattern;
                    holds = !holds;
                }
                return Values(pattern, place) is { } values ? On(fits.Expression, values, !holds, place) : Plain(fits.WithPattern(pattern), holds, place);
            case InvocationExpressionSyntax call when Compared(call) is var (subject, against) && Constant(against, place) is { } value:
                return On(subject, [value], !truth, place);
            case LiteralExpressionSyntax literal when literal.IsKind(SyntaxKind.TrueLiteralExpression) || literal.IsKind(SyntaxKind.FalseLiteralExpression):
                return null;
            case IdentifierNameSyntax name when Behind(name, place) is { } behind:
                return Conditions(behind, truth, place) is { } known ? Named(known, name.Identifier.Text, behind) : null;
            default:
                return Plain(expression, truth, place);
        }
    }

    private static IReadOnlyList<Condition>? Both(IReadOnlyList<Condition>? left, IReadOnlyList<Condition>? right) =>
        left is null || right is null ? null : [.. left, .. right];

    // one of two alternatives: other values where both are about one switch, and else any of the two; what always holds
    // needs no alternative
    private static IReadOnlyList<Condition>? Either(IReadOnlyList<Condition>? left, IReadOnlyList<Condition>? right) =>
        left is null || right is null ? null
            : left.Count == 0 || right.Count == 0 ? []
            : left is [{ Any: null } one] && right is [{ Any: null } other] && one.Switch == other.Switch && one.Not == other.Not
            ? [new Condition { Switch = one.Switch, Not = one.Not, Values = one.Not ? one.Values.Intersect(other.Values).ToList() : one.Values.Union(other.Values).ToList() }]
            : [new Condition { Any = [.. Ways(left), .. Ways(right)] }];

    private static List<List<Condition>> Ways(IReadOnlyList<Condition> one) => one is [{ Any: { } ways }] ? ways : [[.. one]];

    // what holds where conditions do not hold together; nothing where they always do, or cannot be read
    private static IReadOnlyList<Condition>? Negated(IReadOnlyList<Condition>? conditions) =>
        conditions is null or [] ? null : conditions.Select(Negated).Aggregate(Either);

    private static IReadOnlyList<Condition>? Negated(Condition one) =>
        one.Any is null
            ? [new Condition { Switch = one.Switch, Values = one.Values, Not = !one.Not }]
            : one.Any.Select(way => Negated(way)).Aggregate(Both);

    private static (ExpressionSyntax Subject, ExpressionSyntax Against)? Compared(InvocationExpressionSyntax call)
    {
        if (call.Expression is not MemberAccessExpressionSyntax { Name.Identifier.Text: "Equals" } equals)
        {
            return null;
        }
        var given = call.ArgumentList.Arguments;
        return equals.Expression.ToString() is "string" or "String" or "object" && given.Count >= 2 ? (given[0].Expression, given[1].Expression)
            : given.Count >= 1 ? (equals.Expression, given[0].Expression)
            : null;
    }

    private List<string>? Values(PatternSyntax pattern, Place place) => pattern switch
    {
        ConstantPatternSyntax constant => Constant(constant.Expression, place) is { } value ? [value] : null,
        ParenthesizedPatternSyntax inner => Values(inner.Pattern, place),
        BinaryPatternSyntax either when either.IsKind(SyntaxKind.OrPattern) => Values(either.Left, place) is { } left && Values(either.Right, place) is { } right ? [.. left, .. right] : null,
        _ => null,
    };

    private string? Constant(ExpressionSyntax? expression, Place place)
    {
        if (expression is null)
        {
            return null;
        }
        var model = Model(expression.SyntaxTree);
        if (model.GetSymbolInfo(expression).Symbol is IFieldSymbol { ContainingType.TypeKind: TypeKind.Enum } member)
        {
            return member.Name;
        }
        var constant = model.GetConstantValue(expression);
        return constant.HasValue ? Text(constant.Value) : null;
    }

    private static string Text(object? value) => value switch
    {
        null => "null",
        bool flag => flag ? "Yes" : "No",
        _ => Convert.ToString(value, System.Globalization.CultureInfo.InvariantCulture) ?? "",
    };

    // what a name stands for: what its parameter was given, or what its local variable was set to, once and for all
    private ExpressionSyntax? Behind(IdentifierNameSyntax name, Place place)
    {
        var symbol = Model(name.SyntaxTree).GetSymbolInfo(name).Symbol;
        if (symbol is IParameterSymbol && place.Given.TryGetValue(symbol, out var given))
        {
            return given;
        }
        return symbol is ILocalSymbol && Declared(symbol) is { } declared && !Changes(symbol, declared) ? declared.Initializer?.Value : null;
    }

    private static VariableDeclaratorSyntax? Declared(ISymbol symbol) =>
        symbol.DeclaringSyntaxReferences.Select(one => one.GetSyntax()).OfType<VariableDeclaratorSyntax>().FirstOrDefault();

    private bool Changes(ISymbol symbol, SyntaxNode declared)
    {
        var body = declared.Ancestors().FirstOrDefault(one => one is BaseMethodDeclarationSyntax or LocalFunctionStatementSyntax) ?? declared.SyntaxTree.GetRoot();
        var model = Model(declared.SyntaxTree);
        return body.DescendantNodes().OfType<IdentifierNameSyntax>().Any(one =>
            one.Identifier.Text == symbol.Name
            && (one.Parent is AssignmentExpressionSyntax set && set.Left == one || one.Parent is ArgumentSyntax { RefKindKeyword.RawKind: not 0 } || one.Parent is PostfixUnaryExpressionSyntax { RawKind: not (int)SyntaxKind.SuppressNullableWarningExpression })
            && SymbolEqualityComparer.Default.Equals(model.GetSymbolInfo(one).Symbol, symbol));
    }

    // whether what an expression comes to is settled where the program is composed: it reads no variable that changes
    // and none of a loop, and asks nothing of the services themselves
    private bool Settled(ExpressionSyntax expression, Place place)
    {
        var model = Model(expression.SyntaxTree);
        foreach (var name in expression.DescendantNodesAndSelf().OfType<IdentifierNameSyntax>())
        {
            var symbol = model.GetSymbolInfo(name).Symbol;
            if (symbol is ILocalSymbol && (Declared(symbol) is not { } declared || (declared.Initializer is not null && Changes(symbol, declared))))
            {
                return false;
            }
            var type = symbol switch { ILocalSymbol local => local.Type, IParameterSymbol parameter => parameter.Type, IPropertySymbol property => property.Type, _ => null };
            if (type?.Name is "IServiceCollection" or "ServiceCollection" or "Random" || symbol is IPropertySymbol { Name: "Now" or "UtcNow" or "Today" })
            {
                return false;
            }
        }
        return true;
    }

    private IReadOnlyList<Condition>? Plain(ExpressionSyntax expression, bool truth, Place place)
    {
        if (!Settled(expression, place))
        {
            return null;
        }
        var id = Identity(expression, place);
        _switches.TryAdd(id, (Named(expression, id), ["Yes", "No"]));
        return [new Condition { Switch = id, Values = [truth ? "Yes" : "No"] }];
    }

    private IReadOnlyList<Condition>? On(ExpressionSyntax subject, List<string> values, bool not, Place place)
    {
        while (subject is ParenthesizedExpressionSyntax inner)
        {
            subject = inner.Expression;
        }
        var name = subject as IdentifierNameSyntax;
        if (name is not null && Behind(name, place) is { } behind)
        {
            subject = behind;
        }
        if (values is ["Yes"] or ["No"] && Model(subject.SyntaxTree).GetTypeInfo(subject).Type?.SpecialType == SpecialType.System_Boolean)
        {
            return Conditions(subject, values[0] == "Yes" != not, place);
        }
        if (!Settled(subject, place))
        {
            return null;
        }
        var id = Identity(subject, place);
        if (!_switches.TryGetValue(id, out var held))
        {
            held = (Named(subject, id), []);
            if (name is not null)
            {
                held.Of.Label = Words(name.Identifier.Text);
            }
            _switches[id] = held;
        }
        held.Values.AddRange(values.Where(one => !held.Values.Contains(one)));
        return [new Condition { Switch = id, Values = values, Not = not }];
    }

    private string Identity(ExpressionSyntax expression, Place place)
    {
        var text = Regex.Replace(expression.ToString(), @"\s+", " ");
        foreach (var name in expression.DescendantNodesAndSelf().OfType<IdentifierNameSyntax>().ToList())
        {
            if (Behind(name, place) is { } behind && behind != expression)
            {
                text = Regex.Replace(text, $@"\b{Regex.Escape(name.Identifier.Text)}\b", behind.ToString().Replace("$", "$$"));
            }
        }
        return text;
    }

    private Switch Named(ExpressionSyntax expression, string id)
    {
        var (file, line) = At(expression);
        return new Switch { Id = id, Label = Label(expression), Code = Short(expression.ToString()), File = file, Line = line };
    }

    private IReadOnlyList<Condition> Named(IReadOnlyList<Condition> known, string name, ExpressionSyntax behind)
    {
        // a condition a variable stands for is called as the variable is, where it is one condition
        if (known is [{ Any: null } one] && _switches.TryGetValue(one.Switch, out var held) && held.Values is ["Yes", "No"] && behind is not IdentifierNameSyntax)
        {
            held.Of.Label = Words(name);
        }
        return known;
    }

    // what a condition is called: the word the program itself is given, as "--live" or "Storage", or the name of what
    // is asked, as Development
    private static string Label(ExpressionSyntax expression)
    {
        var word = expression.DescendantNodesAndSelf().OfType<LiteralExpressionSyntax>().Where(one => one.IsKind(SyntaxKind.StringLiteralExpression)).Select(one => one.Token.ValueText).FirstOrDefault(one => one.Length > 0);
        if (word is not null)
        {
            return word;
        }
        return expression switch
        {
            InvocationExpressionSyntax { Expression: MemberAccessExpressionSyntax called } => Words(Regex.Replace(called.Name.Identifier.Text, "^(Is|Has|Get)(?=[A-Z])", "")),
            MemberAccessExpressionSyntax member => Words(member.Name.Identifier.Text),
            IdentifierNameSyntax name => Words(name.Identifier.Text),
            _ => Short(expression.ToString()),
        };
    }

    private static string Words(string name)
    {
        var words = Regex.Replace(name.TrimStart('_'), "(?<=[a-z0-9])(?=[A-Z])", " ").ToLowerInvariant();
        return words.Length == 0 ? name : char.ToUpperInvariant(words[0]) + words[1..];
    }

    private static string Short(string text)
    {
        var line = Regex.Replace(text, @"\s+", " ").Trim();
        return line.Length > 300 ? line[..299] + "…" : line;
    }

    // ---- the registrations -------------------------------------------------------------------------------------------

    private void Call(InvocationExpressionSyntax call, Place place)
    {
        var model = Model(call.SyntaxTree);
        var method = Method(model, call);
        var name = Called(call);
        var member = call.Expression as MemberAccessExpressionSyntax;
        // what it is called on comes first, as each registration of a chain does
        if (name is not null && Autofac(call, name, model, place))
        {
            return;
        }
        Walk(member?.Expression, place);
        var source = method is null ? null : (method.ReducedFrom ?? method).OriginalDefinition;
        var body = source?.DeclaringSyntaxReferences.Select(one => one.GetSyntax()).Select(Body).FirstOrDefault(one => one is not null);
        if (name is null)
        {
            Children(call, place);
        }
        else if (body is not null && source is not null)
        {
            Arguments(call, place);
            Into(call, method!, source, body, place);
        }
        else if (Registers(call, name, model, place))
        {
            // read as what it is
        }
        else if (_asks.Contains(name))
        {
            Ask(call, name, model, place);
        }
        else
        {
            Arguments(call, place);
            if (name.StartsWith("Add") && IsServices(member, model) && !_framework.Contains(name))
            {
                Say($"What {name} registers is not in this code.", call, true);
            }
            _controllers |= name is "AddControllers" or "AddControllersWithViews" or "AddMvc";
        }
    }

    // whether a method is called on a collection of services: by its type, or by its name where that is not known
    private static bool IsServices(MemberAccessExpressionSyntax? member, SemanticModel model) =>
        member is not null && (model.GetTypeInfo(member.Expression).Type is { TypeKind: not TypeKind.Error } type ? IsCollection(type) : Regex.IsMatch(member.Expression.ToString(), @"\b[sS]ervices\b"));

    private static string? Called(InvocationExpressionSyntax call) => call.Expression switch
    {
        MemberAccessExpressionSyntax member => member.Name.Identifier.Text,
        MemberBindingExpressionSyntax member => member.Name.Identifier.Text,
        SimpleNameSyntax simple => simple.Identifier.Text,
        _ => null,
    };

    private static SyntaxNode? Body(SyntaxNode declared) => declared switch
    {
        MethodDeclarationSyntax method => (SyntaxNode?)method.Body ?? method.ExpressionBody,
        LocalFunctionStatementSyntax inner => (SyntaxNode?)inner.Body ?? inner.ExpressionBody,
        _ => null,
    };

    private void Arguments(InvocationExpressionSyntax call, Place place)
    {
        foreach (var argument in call.ArgumentList.Arguments)
        {
            Walk(argument.Expression, place);
        }
    }

    // a method of the program itself, walked with what it was given
    private void Into(InvocationExpressionSyntax call, IMethodSymbol method, IMethodSymbol source, SyntaxNode body, Place place)
    {
        if (place.Depth >= DeepestCall || !_within.Add(source))
        {
            return;
        }
        var given = new Dictionary<ISymbol, ExpressionSyntax>(place.Given, SymbolEqualityComparer.Default);
        var skipped = source.IsExtensionMethod && !IsTypeName(call) ? 1 : 0;
        for (var at = 0; at < call.ArgumentList.Arguments.Count; at++)
        {
            var argument = call.ArgumentList.Arguments[at];
            var parameter = argument.NameColon is { } named ? source.Parameters.FirstOrDefault(one => one.Name == named.Name.Identifier.Text) : source.Parameters.ElementAtOrDefault(at + skipped);
            if (parameter is not null)
            {
                given[parameter] = argument.Expression is IdentifierNameSyntax name && Behind(name, place) is { } behind ? behind : argument.Expression;
            }
        }
        Walk(body, place with { Given = given, Depth = place.Depth + 1, Often = place.Often || Calls(source.Name) > 1 });
        _within.Remove(source);
    }

    // how often the code calls a method of a name, which is once at most where what it makes is made once
    private int Calls(string name)
    {
        _calls ??= sources.Compilations.SelectMany(one => one.SyntaxTrees)
            .SelectMany(tree => tree.GetRoot().DescendantNodes().OfType<SimpleNameSyntax>())
            .Where(one => one.Parent is InvocationExpressionSyntax or ArgumentSyntax or EqualsValueClauseSyntax || one.Parent is MemberAccessExpressionSyntax member && member.Name == one)
            .GroupBy(one => one.Identifier.Text)
            .ToDictionary(one => one.Key, one => one.Count());
        return _calls.GetValueOrDefault(name);
    }

    // whether an extension method is called as the static method it is, on the name of its class
    private bool IsTypeName(InvocationExpressionSyntax call) =>
        call.Expression is MemberAccessExpressionSyntax member && Model(call.SyntaxTree).GetSymbolInfo(member.Expression).Symbol is INamedTypeSymbol;

    private bool Registers(InvocationExpressionSyntax call, string name, SemanticModel model, Place place)
    {
        var types = Typed(call, model);
        var arguments = call.ArgumentList.Arguments;
        var adds = _adds.Match(name);
        var describes = _describes.Match(name);
        if (adds.Success || (describes.Success && call.Expression.ToString().Contains("ServiceDescriptor")))
        {
            var match = adds.Success ? adds : describes;
            var life = match.Groups[adds.Success ? 3 : 2].Value.ToLowerInvariant();
            var keyed = match.Groups[adds.Success ? 2 : 1].Success;
            Register(call, types, [.. arguments.Select(one => one.Expression)], life, keyed, adds.Success && adds.Groups[1].Success, place);
            return true;
        }
        switch (name)
        {
            case "AddHostedService" when types.Count == 1:
                Add(call, new Registration { Service = "Microsoft.Extensions.Hosting.IHostedService", Type = Name(types[0]), Life = "singleton" }, place);
                _answer.Roots.Add(new Root { Type = Name(types[0]), Note = "Hosted service", When = Under(place) });
                return true;
            case "AddDbContext" or "AddDbContextPool" when types.Count >= 1:
                Add(call, new Registration { Service = Name(types[0]), Type = Name(types[^1]), Life = Lifetime(arguments, "scoped", model) }, place);
                return true;
            case "AddDbContextFactory" when types.Count >= 1:
                Add(call, new Registration { Service = Name(types[0]), Type = Name(types[0]), Life = "scoped" }, place);
                return true;
            case "AddHttpClient":
                if (types.Count >= 1)
                {
                    Add(call, new Registration { Service = Name(types[0]), Type = Name(types[^1]), Life = "transient" }, place);
                }
                return true;
            case "AddKeyedHttpClient":
                return true;
            case "RemoveAll" when types.Count == 1:
                Add(call, new Registration { Service = Name(types[0]), How = "removed" }, place);
                return true;
            case "Replace" or "Add" or "TryAdd" or "TryAddEnumerable" when arguments is [{ Expression: var described }]:
                return Described(described, model, name, place);
            default:
                return false;
        }
    }

    private bool Described(ExpressionSyntax described, SemanticModel model, string name, Place place)
    {
        var before = _answer.Registrations.Count;
        if (described is InvocationExpressionSyntax call && Called(call) is { } called && _describes.IsMatch(called))
        {
            Registers(call, called, model, place);
        }
        else if (described is ObjectCreationExpressionSyntax made && made.Type.ToString().EndsWith("ServiceDescriptor") && made.ArgumentList is { } list)
        {
            Register(made, [], [.. list.Arguments.Take(2).Select(one => one.Expression)], Lifetime(list.Arguments, "unknown", model), false, false, place);
        }
        foreach (var one in _answer.Registrations.Skip(before))
        {
            one.Try = name == "TryAdd";
            one.Replaces = name == "Replace";
        }
        return _answer.Registrations.Count > before;
    }

    private static string Lifetime(SeparatedSyntaxList<ArgumentSyntax> arguments, string otherwise, SemanticModel model)
    {
        foreach (var argument in arguments)
        {
            if (model.GetTypeInfo(argument.Expression).Type?.Name == "ServiceLifetime" || argument.Expression.ToString().Contains("ServiceLifetime."))
            {
                return argument.Expression is MemberAccessExpressionSyntax { Name.Identifier.Text: "Singleton" or "Scoped" or "Transient" } said ? said.Name.Identifier.Text.ToLowerInvariant() : "unknown";
            }
        }
        return otherwise;
    }

    private static List<ITypeSymbol> Typed(InvocationExpressionSyntax call, SemanticModel model)
    {
        var name = call.Expression switch { MemberAccessExpressionSyntax member => member.Name, SimpleNameSyntax simple => simple, _ => null };
        return name is GenericNameSyntax generic ? [.. generic.TypeArgumentList.Arguments.Select(one => model.GetTypeInfo(one).Type).OfType<ITypeSymbol>()] : [];
    }

    private void Register(ExpressionSyntax call, List<ITypeSymbol> types, List<ExpressionSyntax> given, string life, bool keyed, bool only, Place place)
    {
        var model = Model(call.SyntaxTree);
        while (given.Count > 0 && given[0] is TypeOfExpressionSyntax of && types.Count < 2)
        {
            if (model.GetTypeInfo(of.Type).Type is { } type)
            {
                types.Add(type);
            }
            given.RemoveAt(0);
            // the key of a keyed one stands between the two
            if (keyed && given.Count > 1 && given[1] is TypeOfExpressionSyntax)
            {
                given.Reverse(0, 2);
            }
        }
        string? key = null;
        if (keyed && given.Count > 0)
        {
            key = Constant(given[^1] is LambdaExpressionSyntax ? given[0] : given[^1], place) ?? Constant(given[0], place) ?? Short(given[0].ToString());
            given.RemoveAll(one => one is not LambdaExpressionSyntax and not TypeOfExpressionSyntax);
        }
        var made = given.FirstOrDefault();
        if (types.Count == 0 && made is not null && model.GetTypeInfo(made).Type is { } inferred && made is not LambdaExpressionSyntax)
        {
            types.Add(inferred);
        }
        if (types.Count == 0 && made is LambdaExpressionSyntax { ExpressionBody: { } body } && model.GetTypeInfo(body).Type is { } answered)
        {
            types.Add(answered);
        }
        if (types.Count == 0)
        {
            Say($"What is registered here cannot be read: {Short(call is InvocationExpressionSyntax said ? Tail(said) : call.ToString())}", call, false);
            return;
        }
        var service = Name(types[0]);
        if (made is null || (types.Count == 2 && made is not LambdaExpressionSyntax))
        {
            Add(call, new Registration { Service = service, Key = key, Type = Name(types[^1]), Life = life, Try = only }, place);
            return;
        }
        foreach (var (expression, under) in Outcomes(made is LambdaExpressionSyntax lambda ? (SyntaxNode?)lambda.ExpressionBody ?? lambda.Block : made, place))
        {
            var one = new Registration { Service = service, Key = key, Life = life, Try = only, How = made is LambdaExpressionSyntax ? "factory" : "instance" };
            Answered(expression, one, types[^1], under);
            Add(call, one, under);
        }
    }

    // what a factory answers: one expression, or one for each of its conditions
    private IEnumerable<(ExpressionSyntax? Answer, Place Under)> Outcomes(SyntaxNode? body, Place place)
    {
        switch (body)
        {
            case ParenthesizedExpressionSyntax inner:
                return Outcomes(inner.Expression, place);
            case CastExpressionSyntax cast:
                return Outcomes(cast.Expression, place);
            case ConditionalExpressionSyntax either:
                return Outcomes(either.WhenTrue, place.Under(Conditions(either.Condition, true, place))).Concat(Outcomes(either.WhenFalse, place.Under(Conditions(either.Condition, false, place))));
            case SwitchExpressionSyntax chosen:
                return Arms(chosen, place).Where(one => one.Arm is not ThrowExpressionSyntax).SelectMany(one => Outcomes(one.Arm, one.Under));
            case BlockSyntax block:
                var returned = Returned(block.Statements, place).ToList();
                return returned.Count > 0 ? returned : [(null, place)];
            case ExpressionSyntax expression:
                return [(expression, place)];
            default:
                return [(null, place)];
        }
    }

    private IEnumerable<(ExpressionSyntax? Answer, Place Under)> Returned(IEnumerable<StatementSyntax> statements, Place place)
    {
        foreach (var statement in statements)
        {
            switch (statement)
            {
                case ReturnStatementSyntax returned:
                    foreach (var one in Outcomes(returned.Expression, place))
                    {
                        yield return one;
                    }
                    yield break;
                case BlockSyntax block:
                    foreach (var one in Returned(block.Statements, place))
                    {
                        yield return one;
                    }
                    break;
                case IfStatementSyntax branch:
                    var not = Conditions(branch.Condition, false, place);
                    foreach (var one in Returned([branch.Statement], place.Under(Conditions(branch.Condition, true, place))))
                    {
                        yield return one;
                    }
                    if (branch.Else is { } other)
                    {
                        foreach (var one in Returned([other.Statement], place.Under(not)))
                        {
                            yield return one;
                        }
                    }
                    if (Ends(branch.Statement))
                    {
                        place = place.Under(not);
                    }
                    break;
            }
        }
    }

    // what class stands behind what a factory answers, and what it is given in place of what its constructor asks for
    private void Answered(ExpressionSyntax? expression, Registration one, ITypeSymbol service, Place place)
    {
        if (expression is IdentifierNameSyntax name && Behind(name, place) is { } behind)
        {
            expression = behind;
        }
        var model = expression is null ? null : Model(expression.SyntaxTree);
        switch (expression)
        {
            case BaseObjectCreationExpressionSyntax made:
                var type = model!.GetTypeInfo(made).Type;
                one.Type = type is null ? null : Name(type);
                one.Gives = Gives(made, model!, place);
                return;
            case InvocationExpressionSyntax call when Called(call) is { } called && _asks.Contains(called) && Typed(call, model!) is [var asked]:
                one.Same = Name(asked);
                return;
            case InvocationExpressionSyntax call when Called(call) == "CreateInstance" && Typed(call, model!) is [var created]:
                one.Type = Name(created);
                return;
            case not null when model!.GetTypeInfo(expression).Type is { TypeKind: TypeKind.Class or TypeKind.Struct } known && (!known.IsAbstract || one.How == "instance"):
                one.Type = Name(known);
                return;
        }
        if (service.TypeKind == TypeKind.Class && !service.IsAbstract)
        {
            one.Type = Name(service);
        }
        else
        {
            Say($"Which class answers for {service.ToDisplayString(_short)} cannot be read from its factory.", expression, false);
        }
    }

    private Dictionary<string, Given>? Gives(BaseObjectCreationExpressionSyntax made, SemanticModel model, Place place)
    {
        var info = model.GetSymbolInfo(made);
        if ((info.Symbol ?? info.CandidateSymbols.FirstOrDefault()) is not IMethodSymbol constructor)
        {
            return null;
        }
        var gives = new Dictionary<string, Given>();
        foreach (var set in (made.Initializer?.Expressions ?? default).OfType<AssignmentExpressionSyntax>())
        {
            if (model.GetSymbolInfo(set.Left).Symbol is not IPropertySymbol property || !Matters(property.Type))
            {
                continue;
            }
            if (Asked(set.Right, model, place) is { } answered)
            {
                gives[property.Name] = answered;
                _byHand.Add((Name(constructor.ContainingType), property.Name));
            }
            else if (model.GetTypeInfo(set.Right).Type is { TypeKind: TypeKind.Class } held && InSource(held))
            {
                gives[property.Name] = new Given { Type = Name(held) };
                _byHand.Add((Name(constructor.ContainingType), property.Name));
            }
        }
        for (var at = 0; at < made.ArgumentList?.Arguments.Count; at++)
        {
            var argument = made.ArgumentList.Arguments[at];
            var parameter = argument.NameColon is { } named ? constructor.Parameters.FirstOrDefault(one => one.Name == named.Name.Identifier.Text) : constructor.Parameters.ElementAtOrDefault(at);
            var expression = argument.Expression is IdentifierNameSyntax name && Behind(name, place) is { } behind ? behind : argument.Expression;
            if (parameter is null)
            {
                continue;
            }
            var theirs = Model(expression.SyntaxTree);
            if (Asked(expression, theirs, place) is { } asked)
            {
                gives[parameter.Name] = asked;
            }
            else if (theirs.GetTypeInfo(expression).Type is { TypeKind: TypeKind.Class } type && Matters(parameter.Type))
            {
                gives[parameter.Name] = new Given { Type = Name(type) };
            }
        }
        return gives.Count > 0 ? gives : null;
    }

    // what a factory asks the container for, where that is all an expression does
    private Given? Asked(ExpressionSyntax expression, SemanticModel model, Place place) =>
        expression is InvocationExpressionSyntax call && Called(call) is { } called && _asks.Contains(called) && Typed(call, model) is [var asked]
            ? new Given { Service = Name(asked), Key = called.Contains("Keyed") ? Constant(call.ArgumentList.Arguments.LastOrDefault()?.Expression, place) : null }
            : null;

    private void Add(SyntaxNode call, Registration one, Place place)
    {
        var (file, line) = At(call is InvocationExpressionSyntax { Expression: MemberAccessExpressionSyntax member } ? member.Name : call);
        one.File = file;
        one.Line = line;
        one.When = Under(place);
        one.Unsure = place.Unsure;
        one.Code = Short(call is InvocationExpressionSyntax invoked ? Tail(invoked) : call.ToString());
        if (place.Unsure)
        {
            Say($"When this is registered cannot be read from the code: {one.Code}", call, false);
        }
        _answer.Registrations.Add(one);
    }

    // a registration without the ones it is chained to
    private static string Tail(InvocationExpressionSyntax call) =>
        call.Expression is MemberAccessExpressionSyntax { Expression: InvocationExpressionSyntax } member ? "." + member.Name + call.ArgumentList : call.ToString();

    private static List<Condition>? Under(Place place) => place.When.Count == 0 ? null : [.. place.When];

    // builder.RegisterType<Planner>().As<IPlanner>().SingleInstance(), as Autofac has it
    private bool Autofac(InvocationExpressionSyntax call, string name, SemanticModel model, Place place)
    {
        var chain = new List<(string Name, InvocationExpressionSyntax Call)>();
        for (ExpressionSyntax? at = call; at is InvocationExpressionSyntax one; at = (one.Expression as MemberAccessExpressionSyntax)?.Expression)
        {
            chain.Add((Called(one) ?? "", one));
        }
        var (first, made) = chain[^1];
        if (first is not ("RegisterType" or "RegisterInstance" or "Register") || made.Expression is not MemberAccessExpressionSyntax { Expression: var on } || model.GetTypeInfo(on).Type is { Name: not "ContainerBuilder", TypeKind: not TypeKind.Error })
        {
            return false;
        }
        var argument = made.ArgumentList.Arguments.FirstOrDefault()?.Expression;
        var type = Typed(made, model).FirstOrDefault()
            ?? (argument is TypeOfExpressionSyntax of ? model.GetTypeInfo(of.Type).Type : argument is LambdaExpressionSyntax { ExpressionBody: { } body } ? model.GetTypeInfo(body).Type : argument is null ? null : model.GetTypeInfo(argument).Type);
        if (type is null)
        {
            return false;
        }
        var life = first == "RegisterInstance" ? "singleton" : "transient";
        var services = new List<(string Service, string? Key)>();
        foreach (var (link, one) in chain.AsEnumerable().Reverse().Skip(1))
        {
            life = link switch
            {
                "SingleInstance" => "singleton",
                "InstancePerLifetimeScope" or "InstancePerMatchingLifetimeScope" or "InstancePerRequest" => "scoped",
                "InstancePerDependency" => "transient",
                _ => life,
            };
            if (link is "As" or "Keyed" or "Named")
            {
                services.AddRange(Typed(one, model).Select(each => (Name(each), link == "As" ? null : Constant(one.ArgumentList.Arguments.FirstOrDefault()?.Expression, place))));
            }
            else if (link == "AsImplementedInterfaces")
            {
                services.AddRange(type.AllInterfaces.Select(each => (Name(each), (string?)null)));
            }
            else if (link == "AsSelf")
            {
                services.Add((Name(type), null));
            }
            else if (link == "PropertiesAutowired")
            {
                _autowired.Add(Name(type));
            }
        }
        if (services.Count == 0)
        {
            services.Add((Name(type), null));
        }
        foreach (var (service, key) in services)
        {
            Add(call, new Registration { Service = service, Key = key, Type = Name(type), Life = life, How = first == "RegisterType" ? "type" : first == "Register" ? "factory" : "instance", Same = null }, place);
            _answer.Registrations[^1].Code = Short(call.ToString());
        }
        return true;
    }

    // what the program itself asks the container for, where it begins
    private void Ask(InvocationExpressionSyntax call, string name, SemanticModel model, Place place)
    {
        if (Typed(call, model) is not [var type])
        {
            return;
        }
        var (_, line) = At(call);
        _began ??= At(place.From ?? call);
        _asked.Add(new Take
        {
            Name = Uncapped(type.Name),
            Type = Name(type),
            By = "asked",
            Many = name == "GetServices",
            Optional = name is "GetService" or "GetKeyedService",
            Key = name.Contains("Keyed") || name == "ResolveNamed" ? Constant(call.ArgumentList.Arguments.LastOrDefault()?.Expression, place) : null,
            Line = line,
            When = Under(place),
        });
        Arguments(call, place);
    }

    private static string Uncapped(string name)
    {
        var word = name.Length > 1 && name[0] == 'I' && char.IsUpper(name[1]) ? name[1..] : name;
        return char.ToLowerInvariant(word[0]) + word[1..];
    }

    // ---- a program that has no container and makes its classes itself --------------------------------------------------

    private void ByHand()
    {
        foreach (var (made, place) in _handMade)
        {
            var model = Model(made.SyntaxTree);
            if (model.GetTypeInfo(made).Type is not INamedTypeSymbol { TypeKind: TypeKind.Class, IsRecord: false } type || !InSource(type) || IsData(type))
            {
                continue;
            }
            var gives = Gives(made, model, place);
            var (into, target) = Into(made, model);
            if (gives is null && !into)
            {
                continue;
            }
            foreach (var property in Initialised(made, model).Where(one => gives?.ContainsKey(one.Name) == true || one.Type.TypeKind == TypeKind.Interface))
            {
                _byHand.Add((Name(type), property.Name));
            }
            var once = !place.Loop && !place.Often;
            // what is kept or handed on as an interface is what answers for that interface
            var service = target is { TypeKind: TypeKind.Interface } or { TypeKind: TypeKind.Class, IsAbstract: true } ? target : type;
            Add(made, new Registration { Service = Name(service), Type = Name(type), Life = once ? "singleton" : "unknown", How = "made", Gives = gives }, place);
            if (!into)
            {
                _began ??= At(place.From ?? made);
                _asked.Add(new Take { Name = Uncapped(type.Name), Type = Name(service), By = "made", Line = At(made).Line, When = Under(place) });
            }
        }
    }

    // whether what is made is handed to another class, itself or by the variable it is kept in, and as what
    private static (bool Into, ITypeSymbol? Target) Into(ExpressionSyntax made, SemanticModel model)
    {
        var at = made;
        while (at.Parent is ParenthesizedExpressionSyntax or CastExpressionSyntax or ConditionalExpressionSyntax or SwitchExpressionArmSyntax or SwitchExpressionSyntax || at.Parent is BinaryExpressionSyntax { RawKind: (int)SyntaxKind.CoalesceExpression })
        {
            at = at.Parent is SwitchExpressionArmSyntax arm ? (ExpressionSyntax)arm.Parent! : (ExpressionSyntax)at.Parent;
        }
        var target = model.GetTypeInfo(at).ConvertedType;
        // one of a list that is handed on is handed on itself
        while (at.Parent is ExpressionElementSyntax or InitializerExpressionSyntax { RawKind: (int)SyntaxKind.ArrayInitializerExpression or (int)SyntaxKind.CollectionInitializerExpression })
        {
            at = at.Parent is ExpressionElementSyntax ? (ExpressionSyntax)at.Parent.Parent! : at.Parent.Parent as ExpressionSyntax ?? (ExpressionSyntax)at.Parent;
            if (at.Parent is null)
            {
                break;
            }
        }
        if (at.Parent is ArgumentSyntax { Parent.Parent: BaseObjectCreationExpressionSyntax } || at.Parent is AssignmentExpressionSyntax { Parent: InitializerExpressionSyntax })
        {
            return (true, target);
        }
        var symbol = at.Parent switch
        {
            EqualsValueClauseSyntax { Parent: VariableDeclaratorSyntax kept } => model.GetDeclaredSymbol(kept),
            AssignmentExpressionSyntax set when set.Right == at => model.GetSymbolInfo(set.Left).Symbol,
            _ => null,
        };
        if (symbol is null)
        {
            return (false, target);
        }
        var body = made.Ancestors().FirstOrDefault(one => one is BaseMethodDeclarationSyntax) ?? made.SyntaxTree.GetRoot();
        var handed = body.DescendantNodes().OfType<IdentifierNameSyntax>().Any(one =>
            one.Identifier.Text == symbol.Name
            && (one.Parent is ArgumentSyntax { Parent.Parent: BaseObjectCreationExpressionSyntax } || one.Parent is AssignmentExpressionSyntax { Parent: InitializerExpressionSyntax } set && set.Right == one)
            && SymbolEqualityComparer.Default.Equals(model.GetSymbolInfo(one).Symbol, symbol));
        return (handed, target);
    }

    // the properties that are set where a class is made
    private static IEnumerable<IPropertySymbol> Initialised(BaseObjectCreationExpressionSyntax made, SemanticModel model) =>
        (made.Initializer?.Expressions ?? default).OfType<AssignmentExpressionSyntax>().Select(one => model.GetSymbolInfo(one.Left).Symbol).OfType<IPropertySymbol>().Where(one => Matters(one.Type));

    // ---- the types ---------------------------------------------------------------------------------------------------

    private void Roots(bool focused)
    {
        if (_asked.Count > 0 && !focused)
        {
            _answer.Types.Add(new TypeRead { Name = "Program", Label = "Program", Form = "program", File = _began?.File, Line = _began?.Line ?? 0 });
            _answer.Types[0].Takes.AddRange(_asked.DistinctBy(one => (one.Type, one.Key, Condition.Key(one.When))));
            _answer.Roots.Insert(0, new Root { Type = "Program", Note = _asked.Any(one => one.By == "made") ? "Makes its classes itself" : "Where the program begins" });
        }
        foreach (var type in Declared())
        {
            var note = _controllers && !focused && Derives(type, "ControllerBase") ? "Controller" : !focused && Derives(type, "ComponentBase") ? "Component" : focused && sources.IsOwn(PathOf(type)) ? "" : null;
            if (note is null || type.TypeKind != TypeKind.Class || type.IsAbstract || type.IsStatic || IsData(type) || (Takes(type).All(one => one.Value) && note.Length > 0))
            {
                continue;
            }
            var name = Name(type);
            if (note.Length > 0 && _answer.Registrations.All(one => one.Type != name))
            {
                _answer.Registrations.Add(new Registration { Service = name, Type = name, Life = "scoped", How = "framework", File = File(type), Line = Line(type), Code = note == "Controller" ? "AddControllers()" : "" });
            }
            if (focused && Takes(type).All(one => one.Value) && _answer.Registrations.All(one => one.Type != name))
            {
                continue;
            }
            _answer.Roots.Add(new Root { Type = name, Note = note });
        }
    }

    private IEnumerable<INamedTypeSymbol> Declared()
    {
        foreach (var tree in sources.Compilations.SelectMany(one => one.SyntaxTrees).Where(one => one.FilePath.Length > 0 && sources.IsOwn(one.FilePath)))
        {
            var model = Model(tree);
            foreach (var declared in tree.GetRoot().DescendantNodes().OfType<TypeDeclarationSyntax>())
            {
                if (model.GetDeclaredSymbol(declared) is INamedTypeSymbol type && type.DeclaringSyntaxReferences[0].GetSyntax() == declared)
                {
                    yield return type;
                }
            }
        }
    }

    private static bool Derives(ITypeSymbol type, string name)
    {
        for (var at = type.BaseType; at is not null; at = at.BaseType)
        {
            if (at.Name == name)
            {
                return true;
            }
        }
        return false;
    }

    // every type that was named, and, of those, every type a class of the code takes
    private void Describe()
    {
        var described = new HashSet<string>();
        var waiting = new Queue<string>(_answer.Registrations.SelectMany(one => new[] { one.Service, one.Type, one.Same }.Concat(one.Gives?.Values.SelectMany(each => new[] { each.Service, each.Type }) ?? [])).OfType<string>()
            .Concat(_answer.Roots.Select(one => one.Type)).Concat(_asked.Select(one => one.Type)));
        while (waiting.TryDequeue(out var name))
        {
            if (!described.Add(name) || !_seen.TryGetValue(name, out var type))
            {
                continue;
            }
            var read = new TypeRead { Name = name, Label = type.ToDisplayString(_short), Form = Form(type), File = File(type), Line = Line(type) };
            if (InSource(type) && type.TypeKind == TypeKind.Class)
            {
                read.Takes.AddRange(Takes(type));
            }
            foreach (var take in read.Takes.Where(one => !one.Value))
            {
                waiting.Enqueue(take.Type);
            }
            _answer.Types.Add(read);
        }
    }

    private static string Form(INamedTypeSymbol type) => type.TypeKind switch
    {
        TypeKind.Interface => "interface",
        TypeKind.Struct => "struct",
        TypeKind.Delegate => "delegate",
        TypeKind.Error => "unknown",
        _ => type.IsAbstract ? "abstract" : type.IsRecord ? "record" : "class",
    };

    private List<Take> Takes(INamedTypeSymbol type)
    {
        var takes = new List<Take>();
        // the constructor a container calls: the marked one, else the one that takes the most; a class that
        // the program makes itself may be made by a method of its own, with one that nothing else can call
        var constructor = type.InstanceConstructors.Where(one => !one.IsImplicitlyDeclared || one.Parameters.Length > 0).Where(one => one.DeclaredAccessibility is Accessibility.Public or Accessibility.Internal || _answer.Registrations.Any(each => each.How == "made" && each.Type == Name(type)))
            .OrderByDescending(one => Marked(one, "ActivatorUtilitiesConstructor")).ThenByDescending(one => one.Parameters.Length).FirstOrDefault();
        foreach (var parameter in constructor?.Parameters ?? [])
        {
            takes.Add(Taken(parameter.Type, parameter.Name, "constructor", parameter, parameter.HasExplicitDefaultValue || parameter.NullableAnnotation == NullableAnnotation.Annotated));
        }
        for (var at = type; at is not null && InSource(at); at = at.BaseType)
        {
            foreach (var member in at.GetMembers())
            {
                if (member is IPropertySymbol { SetMethod: not null } property && (_injects.Any(one => Marked(property, one)) || _byHand.Contains((Name(type), property.Name)) || (_autowired.Contains(Name(type)) && property.DeclaredAccessibility == Accessibility.Public && Matters(property.Type))))
                {
                    takes.Add(Taken(property.Type, property.Name, "property", property, property.NullableAnnotation == NullableAnnotation.Annotated));
                }
                else if (member is IFieldSymbol { IsImplicitlyDeclared: false } field && _injects.Any(one => Marked(field, one)))
                {
                    takes.Add(Taken(field.Type, field.Name, "field", field, field.NullableAnnotation == NullableAnnotation.Annotated));
                }
            }
        }
        takes.AddRange(Located(type));
        return takes;
    }

    // what a class asks the container for itself, where it was given the container
    private IEnumerable<Take> Located(INamedTypeSymbol type)
    {
        foreach (var declared in type.DeclaringSyntaxReferences.Select(one => one.GetSyntax()))
        {
            var model = Model(declared.SyntaxTree);
            foreach (var call in declared.DescendantNodes().OfType<InvocationExpressionSyntax>())
            {
                if (Called(call) is { } name && _asks.Contains(name) && call.Expression is MemberAccessExpressionSyntax && Typed(call, model) is [var asked])
                {
                    yield return new Take { Name = Uncapped(asked.Name), Type = Name(asked), By = "asked", Many = name == "GetServices", Optional = name is "GetService" or "GetKeyedService", Line = At(call).Line };
                }
            }
        }
    }

    private Take Taken(ITypeSymbol type, string name, string by, ISymbol symbol, bool optional)
    {
        var many = type is IArrayTypeSymbol || (type is INamedTypeSymbol { TypeArguments.Length: 1 } list && _lists.Contains(list.Name));
        var of = type is IArrayTypeSymbol array ? array.ElementType : many ? ((INamedTypeSymbol)type).TypeArguments[0] : type;
        many = many && Matters(of) && !of.IsRecord;
        var used = many ? of : type;
        var key = symbol.GetAttributes().FirstOrDefault(one => one.AttributeClass?.Name is "FromKeyedServicesAttribute" or "FromKeyedServices" or "InjectAttribute" && one.ConstructorArguments.Length > 0);
        return new Take
        {
            Name = name,
            Type = Name(used),
            Open = used is INamedTypeSymbol { IsGenericType: true } generic ? Name(generic.ConstructUnboundGenericType()) : null,
            By = by,
            Many = many,
            Optional = optional,
            Value = !Matters(used),
            Given = !InSource(used) && _host.Contains(used.Name),
            Key = key?.ConstructorArguments.FirstOrDefault() is { Kind: not TypedConstantKind.Error, IsNull: false } said ? Text(said.Value) : null,
            Line = symbol.Locations.FirstOrDefault(one => one.IsInSource)?.GetLineSpan().StartLinePosition.Line + 1 ?? 0,
        };
    }

    private static bool Marked(ISymbol symbol, string attribute) =>
        symbol.GetAttributes().Any(one => one.AttributeClass?.Name == attribute || one.AttributeClass?.Name == attribute + "Attribute");

    // whether a type can be a service: no number, text, date or list of those
    private static bool Matters(ITypeSymbol type) =>
        type.TypeKind is TypeKind.Interface or TypeKind.Class or TypeKind.Error && type.SpecialType == SpecialType.None
        && !(type.Name is "CancellationToken" or "Uri" or "Version" or "Type" or "Task" or "Dictionary" or "IDictionary" or "IReadOnlyDictionary" or "HashSet" or "ISet" or "JsonSerializerOptions")
        && !(type is INamedTypeSymbol { TypeArguments.Length: > 0 } list && _lists.Contains(list.Name));

    private static bool IsData(INamedTypeSymbol type) =>
        type.IsRecord || Derives(type, "Exception") || Derives(type, "EventArgs") || Derives(type, "Attribute");

    private static bool InSource(ITypeSymbol type) => type.DeclaringSyntaxReferences.Length > 0;

    private static string PathOf(ITypeSymbol type) => type.DeclaringSyntaxReferences.FirstOrDefault()?.SyntaxTree.FilePath ?? "";

    private string? File(ITypeSymbol type) => PathOf(type) is { Length: > 0 } path ? sources.From(path) : null;

    private static int Line(ITypeSymbol type) => type.Locations.FirstOrDefault(one => one.IsInSource)?.GetLineSpan().StartLinePosition.Line + 1 ?? 0;

    private string Name(ITypeSymbol type)
    {
        var plain = type.WithNullableAnnotation(NullableAnnotation.None);
        var name = plain.ToDisplayString(_full);
        if (plain is INamedTypeSymbol named)
        {
            // the one of the source before the one another project sees of it
            if (!_seen.TryGetValue(name, out var held) || (!InSource(held) && InSource(named)))
            {
                _seen[name] = named;
            }
        }
        return name;
    }

    // ---- what is said ------------------------------------------------------------------------------------------------

    private (string? File, int Line) At(SyntaxNode node) =>
        node.SyntaxTree.FilePath.Length == 0 ? (null, 0) : (sources.From(node.SyntaxTree.FilePath), node.GetLocation().GetLineSpan().StartLinePosition.Line + 1);

    private void Say(string message, SyntaxNode? at, bool outside)
    {
        var (file, line) = at is null ? (null, 0) : At(at);
        if (_noted.Add($"{message}{file}{line}"))
        {
            _answer.Notes.Add(new Note { Message = message, File = file, Line = line, Outside = outside });
        }
    }

    // the switches that decide anything, each with every value it was compared with, and the conditions said by the
    // values under which they hold
    private void Settle()
    {
        var conditions = _answer.Registrations.SelectMany(one => Condition.Flat(one.When)).Concat(_answer.Roots.SelectMany(one => Condition.Flat(one.When)))
            .Concat(_answer.Types.SelectMany(one => one.Takes).SelectMany(one => Condition.Flat(one.When))).ToHashSet();
        foreach (var (id, (one, values)) in _switches)
        {
            var theirs = conditions.Where(each => each.Switch == id).ToList();
            if (theirs.Count == 0)
            {
                continue;
            }
            if (values is not ["Yes", "No"])
            {
                values.Add("Other");
            }
            foreach (var condition in theirs.Where(each => each.Not))
            {
                condition.Values = values.Except(condition.Values).ToList();
                condition.Not = false;
            }
            one.Values.AddRange(values.Select(each => new SwitchValue { Id = each, Label = each }));
            // it is told from the others by all its variables stand for, and called by what the code says
            var said = one.Code ?? id;
            var taken = _answer.Switches.Count(each => each.Code == one.Code);
            one.Id = taken == 0 ? said : $"{said} ({taken + 1})";
            foreach (var condition in theirs)
            {
                condition.Switch = one.Id;
            }
            _answer.Switches.Add(one);
        }
    }
}
`;

/* The projects an item is of, each as the compiler sees it: a part of the C# program of analyzer.ts. */
export const SOURCES = String.raw`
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
`;

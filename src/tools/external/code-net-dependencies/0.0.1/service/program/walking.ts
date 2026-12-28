/* What the reader keeps, and how it goes through the statements of a composition: a part of the C# program of analyser.ts. */
export const WALKING = String.raw`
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
`;

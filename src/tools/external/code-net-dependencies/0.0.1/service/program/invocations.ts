/* The calls that lead on to another method or register a service: a part of the C# program of analyzer.ts. */
export const CALLS = String.raw`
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
`;

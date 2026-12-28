/* What Autofac registers, what is asked of a container and what is made by hand: a part of the C# program of analyser.ts. */
export const CONTAINERS = String.raw`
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
`;

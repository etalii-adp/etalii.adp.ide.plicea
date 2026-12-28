/* The types a composition begins at and what each takes: a part of the C# program of analyser.ts. */
export const TYPES = String.raw`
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

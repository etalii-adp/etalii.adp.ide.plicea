/* The values and the switches the conditions name: a part of the C# program of analyzer.ts. */
export const SWITCHES = String.raw`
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
`;

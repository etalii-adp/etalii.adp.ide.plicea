/* What a registration answers with: a part of the C# program of analyser.ts. */
export const REGISTRATIONS = String.raw`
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
`;

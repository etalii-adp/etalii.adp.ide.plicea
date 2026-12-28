/* Under which conditions a statement runs: a part of the C# program of analyser.ts. */
export const CONDITIONS = String.raw`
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
`;

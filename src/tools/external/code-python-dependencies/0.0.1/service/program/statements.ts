/* How the statements and the names of a file are read: a part of the Python program of parser.ts. */
export const STATEMENTS = String.raw`
    def steps(self, body):
        made = []
        for one in body:
            does = getattr(self, 'do_' + type(one).__name__, None)
            for step in does(one) if does else []:
                step.setdefault('line', one.lineno)
                made.append(step)
        return made

    def block(self, body):
        return {'is': 'block', 'body': self.steps(body)}

    def give(self, target, to):
        if isinstance(target, (ast.Tuple, ast.List)):
            parts = [{'name': one.id, 'key': at} for at, one in enumerate(target.elts) if isinstance(one, ast.Name)]
            return {'is': 'parts', 'names': parts, 'to': to}
        return {'is': 'set', 'target': self.expr(target), 'to': to}

    def do_Expr(self, node):
        value = node.value
        # what a context manager or a dependency yields is what it gives, and what follows only clears up
        if isinstance(value, ast.Yield):
            return [{'is': 'return', 'of': self.expr(value)}]
        return [] if isinstance(value, ast.Constant) else [{'is': 'do', 'of': self.expr(value)}]

    def do_Assign(self, node):
        return [self.give(one, self.expr(node.value)) for one in node.targets]

    def do_AnnAssign(self, node):
        if node.value is None:
            return []
        if isinstance(node.target, ast.Name):
            said_type, _ = self.type(node.annotation)
            return [{'is': 'let', 'name': node.target.id, 'type': said_type, 'to': self.expr(node.value)}] \
                if node.col_offset <= self.indent else [self.give(node.target, self.expr(node.value))]
        return [self.give(node.target, self.expr(node.value))]

    indent = 0

    def do_AugAssign(self, node):
        return [{'is': 'do', 'of': self.expr(node.value)}]

    def do_Return(self, node):
        return [{'is': 'return', **({'of': self.expr(node.value)} if node.value else {})}]

    def do_Raise(self, node):
        return [{'is': 'fail', **({'of': self.expr(node.exc)} if node.exc else {})}]

    def do_Break(self, node):
        return [{'is': 'leave'}]

    do_Continue = do_Break

    def do_If(self, node):
        arms = [{'when': self.expr(node.test), 'gives': self.block(node.body)}]
        if node.orelse:
            arms.append({'gives': self.block(node.orelse)})
        return [{'is': 'do', 'of': {'is': 'choose', 'arms': arms, 'line': node.lineno}}]

    def do_Match(self, node):
        subject = self.expr(node.subject)
        arms = []
        for one in node.cases:
            arm = {'gives': self.block(one.body)}
            values = self.values(one.pattern)
            if one.guard is not None or values is None:
                code = said(node.subject) + ' as ' + ' '.join(ast.unparse(one.pattern).split())
                arm['when'] = {'is': 'other', 'parts': [subject], 'code': code, 'line': one.pattern.lineno}
            elif values:
                arm['values'] = values
            arms.append(arm)
        return [{'is': 'do', 'of': {'is': 'choose', 'on': subject, 'arms': arms, 'line': node.lineno}}]

    def values(self, pattern):
        """The values of a case; none of them where it is every other case, and nothing where it says something else."""
        name = type(pattern).__name__
        if name == 'MatchValue':
            return [self.expr(pattern.value)]
        if name == 'MatchSingleton':
            return [self.of_Constant(ast.Constant(pattern.value))]
        if name == 'MatchOr':
            all_of = [self.values(one) for one in pattern.patterns]
            return None if any(not one for one in all_of) else [each for one in all_of for each in one]
        if name == 'MatchAs':
            return [] if pattern.pattern is None else self.values(pattern.pattern)
        return None

    def do_For(self, node):
        names = [one.id for one in ast.walk(node.target) if isinstance(one, ast.Name)]
        return [{'is': 'loop', 'names': names, 'over': self.expr(node.iter), 'body': self.steps(node.body)},
                *self.steps(node.orelse)]

    do_AsyncFor = do_For

    def do_While(self, node):
        return [{'is': 'loop', 'names': [], 'body': [{'is': 'do', 'of': self.expr(node.test)}, *self.steps(node.body)]},
                *self.steps(node.orelse)]

    def do_With(self, node):
        made = []
        for one in node.items:
            code = said(one.context_expr)
            enters = {'is': 'call', 'of': {'is': 'member', 'of': self.expr(one.context_expr), 'name': '__enter__', 'code': code},
                      'args': [], 'code': code, 'line': one.context_expr.lineno}
            made.append(self.give(one.optional_vars, enters) if one.optional_vars else {'is': 'do', 'of': enters})
        return made + self.steps(node.body)

    do_AsyncWith = do_With

    def do_Try(self, node):
        return [{'is': 'try', 'body': self.steps([*node.body, *node.orelse]),
                 'else': self.steps(node.handlers[0].body) if node.handlers else [], 'after': self.steps(node.finalbody)}]

    do_TryStar = do_Try

    def do_FunctionDef(self, node):
        return [{'is': 'let', 'name': node.name, 'to': {'is': 'function', 'of': self.named(node)}}]

    do_AsyncFunctionDef = do_FunctionDef

    # ---- functions and classes

    def function(self, args, body, name, drop=0):
        params = []
        every = [*getattr(args, 'posonlyargs', []), *args.args]
        firsts = [None] * (len(every) - len(args.defaults)) + list(args.defaults)
        all_of = [(one, first, False) for one, first in zip(every, firsts)][drop:]
        if args.vararg:
            all_of.append((args.vararg, None, True))
        all_of += [(one, first, False) for one, first in zip(args.kwonlyargs, args.kw_defaults)]
        for one, first, rest in all_of:
            type_said, marks = self.type(one.annotation)
            if isinstance(first, ast.Call) and last(first.func) in HANDED:
                marks, first = [*marks, self.expr(first)], None
            params.append({'name': one.arg, 'line': one.lineno, **({'type': type_said} if type_said else {}),
                           **({'marks': marks} if marks else {}), **({'first': self.expr(first)} if first else {}),
                           **({'rest': True} if rest else {})})
        return {'name': name, 'params': params, 'body': body}

    def named(self, node, of_class=False):
        marks = [last(one.func if isinstance(one, ast.Call) else one) for one in node.decorator_list]
        shared = of_class and ('staticmethod' in marks or 'classmethod' in marks)
        me = of_class and 'staticmethod' not in marks and bool(node.args.args or getattr(node.args, 'posonlyargs', []))
        if me:
            self.me.append(([*getattr(node.args, 'posonlyargs', []), *node.args.args][0].arg, 'classmethod' in marks))
        elif of_class:
            self.me.append(('', False))
        was, self.indent = self.indent, node.body[0].col_offset
        params = {one.arg for one in ast.walk(node.args) if isinstance(one, ast.arg)}
        outer = {name for one in ast.walk(node) if isinstance(one, (ast.Global, ast.Nonlocal)) for name in one.names}
        lets = [{'is': 'let', 'name': one} for one in assigned(node.body) if one not in params | outer]
        made = self.function(node.args, lets + self.steps(node.body), node.name, 1 if me else 0)
        self.indent = was
        if of_class:
            self.me.pop()
        gives, _ = self.type(node.returns)
        made['line'] = node.lineno
        if gives:
            made['gives'] = gives
        if node.decorator_list:
            made['marks'] = [self.expr(one) for one in node.decorator_list]
        if shared:
            made['shared'] = True
        if 'property' in marks or 'cached_property' in marks:
            made['read'] = True
        return made

    def first_of(self, value):
        """What a field is when it is not given: that of field(default_factory=…) is what it makes."""
        if isinstance(value, ast.Call) and last(value.func) in ('field', 'Field', 'ib', 'attrib'):
            for one in value.keywords:
                if one.arg in ('default_factory', 'factory'):
                    return {'is': 'call', 'of': self.expr(one.value), 'args': [], 'code': said(one.value), 'line': value.lineno}
                if one.arg == 'default':
                    return self.expr(one.value)
            return self.expr(value.args[0]) if value.args and last(value.func) == 'Field' else None
        return self.expr(value)

    def type_of(self, node):
        bases = [last(one) for one in node.bases]
        marks = [last(one.func if isinstance(one, ast.Call) else one) for one in node.decorator_list]
        record = any(one in ('dataclass', 'define', 'frozen', 'mutable', 's', 'attrs') for one in marks)
        model = any(one in MODELS for one in bases)
        fields, functions, makes, params = [], [], None, []
        for one in node.body:
            if isinstance(one, (ast.FunctionDef, ast.AsyncFunctionDef)):
                made = self.named(one, True)
                if one.name == '__init__':
                    makes = made
                elif not any(last(each) == 'overload' for each in one.decorator_list):
                    functions.append(made)
            elif isinstance(one, ast.AnnAssign) and isinstance(one.target, ast.Name):
                type_said, marks_said = self.type(one.annotation)
                shared = last(one.annotation) == 'ClassVar'
                first = self.first_of(one.value) if one.value else None
                field = {'name': one.target.id, 'type': type_said, 'line': one.lineno}
                if shared or not (record or model):
                    fields.append({**field, **({'first': first} if first else {}), **({'shared': True} if shared else {})})
                else:
                    fields.append(field)
                    params.append({**field, 'kept': True, **({'first': first} if first else {}),
                                   **({'marks': marks_said} if marks_said else {})})
            elif isinstance(one, ast.Assign):
                for target in one.targets:
                    if isinstance(target, ast.Name):
                        fields.append({'name': target.id, 'first': self.expr(one.value), 'line': one.lineno})
        # what __init__ says the type of
        known = {one['name'] for one in fields}
        for one in ast.walk(node):
            if isinstance(one, ast.AnnAssign) and isinstance(one.target, ast.Attribute) and one.target.attr not in known:
                fields.append({'name': one.target.attr, 'type': self.type(one.annotation)[0], 'line': one.lineno})
        if makes is None and params:
            makes = {'name': '__init__', 'params': params, 'body': [], 'line': node.lineno}
        abstract = 'ABC' in bases or any(one.arg == 'metaclass' and last(one.value) == 'ABCMeta' for one in node.keywords)
        abstract = abstract or any(last(each) == 'abstractmethod' for one in node.body
                                   if isinstance(one, (ast.FunctionDef, ast.AsyncFunctionDef)) for each in one.decorator_list)
        enum = any(one in ENUMS for one in bases)
        error = any(one.endswith(('Error', 'Exception', 'Warning')) for one in bases)
        plain = [one for one in functions if not one['name'].startswith('__') and not one.get('read')]
        data = enum or error or model or (record and not plain)
        form = 'protocol' if 'Protocol' in bases else 'enum' if enum else 'abstract' if abstract else 'data' if data else 'class'
        return {'name': node.name, 'form': form, 'bases': [name for one in node.bases for name in [dotted(one.value if isinstance(one, ast.Subscript) else one)] if name],
                'fields': fields, 'functions': functions, 'line': node.lineno, **({'makes': makes} if makes else {}),
                **({'data': True} if data else {}), **({'record': True} if record and not data else {}), **({'marks': [self.expr(one) for one in node.decorator_list]} if node.decorator_list else {})}

    # ---- the module

    def read(self):
        for node in ast.walk(self.tree):
            if isinstance(node, ast.Import):
                for one in node.names:
                    name = one.asname or one.name.split('.')[0]
                    self.imports.append({'name': name, 'from': one.name if one.asname else name, 'level': 0})
                    if one.name.split('.')[0] in STANDARD:
                        self.standard.add(name)
            elif isinstance(node, ast.ImportFrom):
                for one in node.names:
                    if one.name == '*':
                        self.all.append({'from': node.module or '', 'level': node.level})
                        continue
                    self.imports.append({'name': one.asname or one.name, 'from': node.module or '', 'what': one.name, 'level': node.level})
                    if not node.level and (node.module or '').split('.')[0] in STANDARD:
                        self.standard.add(one.asname or one.name)
        body = self.tree.body
        functions = [self.named(one) for one in body if isinstance(one, (ast.FunctionDef, ast.AsyncFunctionDef))]
        main = [each for one in body if is_main(one) for each in one.body]
        if main:
            lets = [{'is': 'let', 'name': one} for one in assigned(main)]
            functions.append({'name': '__main__', 'params': [], 'body': lets + self.steps(main), 'line': main[0].lineno})
        rest = [one for one in body if not isinstance(one, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)) and not is_main(one)]
        blocks = [one for one in rest if not isinstance(one, (ast.Assign, ast.AnnAssign))]
        lets = [{'is': 'let', 'name': one} for one in assigned(blocks)]
        steps = [{'is': 'let', 'name': one['target']['name'], 'to': one['to'], 'line': one['line']}
                 if one['is'] == 'set' and one['target']['is'] == 'name' else one for one in self.steps(rest)]
        return {'imports': self.imports, 'all': self.all, 'types': [self.type_of(one) for one in body if isinstance(one, ast.ClassDef)],
                'functions': functions, 'body': lets + steps}


def main():
    sys.setrecursionlimit(5000)
    answer = {'modules': [], 'notes': []}
    for one in json.loads(sys.stdin.buffer.read().decode('utf-8')):
        try:
            answer['modules'].append({'file': one['path'], **Reader(ast.parse(one['text'].lstrip('\ufeff'))).read()})
        except SyntaxError as error:
            answer['notes'].append({'message': 'It could not be read: ' + str(error.msg), 'file': one['path'], 'line': error.lineno or 0})
        except (ValueError, RecursionError) as error:
            answer['notes'].append({'message': 'It could not be read: ' + str(error), 'file': one['path']})
    sys.stdout.write(json.dumps(answer))


main()
`;

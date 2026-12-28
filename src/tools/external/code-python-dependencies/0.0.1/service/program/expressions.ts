/* The start of the Python program (parser.ts), and how it reads types and expressions. */
export const EXPRESSIONS = String.raw`
import ast, json, sys

AROUND = {'Optional', 'Annotated', 'Final', 'Type', 'type', 'ReadOnly', 'Required', 'NotRequired', 'InitVar'}
LISTS = {'list', 'List', 'Sequence', 'Iterable', 'Iterator', 'Collection', 'tuple', 'Tuple', 'set', 'Set', 'frozenset',
         'FrozenSet', 'MutableSequence', 'AsyncIterator', 'AsyncIterable', 'Generator', 'AsyncGenerator', 'deque'}
VALUES = {'str', 'int', 'float', 'bool', 'bytes', 'complex', 'dict', 'object', 'None', 'Any', 'Callable', 'Mapping',
          'Dict', 'MutableMapping', 'Literal', 'range', 'slice', 'bytearray', 'Awaitable', 'Coroutine'}
HANDED = {'Depends', 'Security'}
STANDARD = set(getattr(sys, 'stdlib_module_names', ()))
MODELS = {'BaseModel', 'BaseSettings', 'SQLModel', 'NamedTuple', 'TypedDict', 'Struct'}
ENUMS = {'Enum', 'IntEnum', 'StrEnum', 'Flag', 'IntFlag'}


def last(node):
    """The last word of a name: Depends of fastapi.Depends."""
    if isinstance(node, ast.Subscript):
        return last(node.value)
    if isinstance(node, ast.Attribute):
        return node.attr
    return node.id if isinstance(node, ast.Name) else ''


def dotted(node):
    if isinstance(node, ast.Name):
        return node.id
    if isinstance(node, ast.Attribute):
        of = dotted(node.value)
        return of and of + '.' + node.attr
    return None


def said(node):
    return ' '.join(ast.unparse(node).split())[:300]


def is_main(node):
    return (isinstance(node, ast.If) and isinstance(node.test, ast.Compare) and isinstance(node.test.left, ast.Name)
            and node.test.left.id == '__name__')


def assigned(body):
    """The names a function or a module gives a value, in the blocks of it as well."""
    names = []
    waiting = list(body)
    while waiting:
        one = waiting.pop(0)
        if isinstance(one, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef, ast.Lambda)):
            continue
        if isinstance(one, ast.Name) and isinstance(one.ctx, ast.Store) and one.id not in names:
            names.append(one.id)
        waiting[:0] = list(ast.iter_child_nodes(one))
    return names


class Reader:
    def __init__(self, tree):
        self.tree = tree
        self.me = []
        self.imports = []
        self.all = []
        self.standard = set()

    # ---- types

    def type(self, node):
        """What an annotation says, and what of it is a mark, as Depends(store) of Annotated."""
        if node is None:
            return None, []
        if isinstance(node, ast.Constant) and isinstance(node.value, str):
            try:
                node = ast.parse(node.value, mode='eval').body
            except SyntaxError:
                return {'text': node.value}, []
        text = said(node)
        if isinstance(node, ast.Constant) and node.value is None:
            return {'text': 'None', 'value': True}, []
        if isinstance(node, ast.BinOp) and isinstance(node.op, ast.BitOr):
            sides = [node.left, node.right]
            some = [one for one in sides if not (isinstance(one, ast.Constant) and one.value is None)]
            if len(some) == 1:
                inner, marks = self.type(some[0])
                return {**inner, 'optional': True}, marks
            return {'text': text}, []
        if isinstance(node, ast.Subscript):
            name = last(node)
            parts = node.slice.elts if isinstance(node.slice, ast.Tuple) else [node.slice]
            if name in AROUND and parts:
                inner, marks = self.type(parts[0])
                if name == 'Annotated':
                    marks = marks + [self.expr(one) for one in parts[1:] if isinstance(one, ast.Call)]
                return ({**inner, 'optional': True} if name == 'Optional' else inner), marks
            if name in LISTS and parts:
                inner, marks = self.type(parts[0])
                return {**inner, 'many': True, 'text': inner['text']}, marks
            if name in VALUES:
                return {'text': text, 'value': True}, []
            return {**self.type(node.value)[0], 'text': text}, []
        name = dotted(node)
        if name is None:
            return {'text': text}, []
        if name in VALUES or name.split('.')[-1] in VALUES or name.split('.')[0] in self.standard:
            return {'text': text, 'value': True}, []
        return {'text': text, 'name': name}, []

    # ---- expressions

    def expr(self, node):
        made = self.bare(node)
        if made['is'] not in ('text', 'known', 'name', 'self'):
            made.setdefault('code', said(node))
        if hasattr(node, 'lineno'):
            made.setdefault('line', node.lineno)
        return made

    def bare(self, node):
        does = getattr(self, 'of_' + type(node).__name__, None)
        if does:
            return does(node)
        return {'is': 'other', 'parts': [self.expr(one) for one in ast.iter_child_nodes(node) if isinstance(one, ast.expr)]}

    def of_Constant(self, node):
        if isinstance(node.value, str):
            return {'is': 'text', 'value': node.value}
        named = {None: 'null', True: 'true', False: 'false'}
        plain = node.value is None or isinstance(node.value, bool)
        return {'is': 'known', 'value': named[node.value] if plain else str(node.value)}

    def of_Name(self, node):
        if self.me and node.id == self.me[-1][0]:
            return {'is': 'name', 'name': 'Self'} if self.me[-1][1] else {'is': 'self'}
        return {'is': 'name', 'name': node.id}

    def of_Attribute(self, node):
        if isinstance(node.value, ast.Call) and last(node.value.func) == 'super' and node.attr == '__init__':
            return {'is': 'name', 'name': 'super'}
        return {'is': 'member', 'of': self.expr(node.value), 'name': node.attr}

    def of_Subscript(self, node):
        name = last(node)
        if name in ('Provide', 'Closing', 'Provider'):
            return {'is': 'call', 'of': self.expr(node.value), 'args': [{'value': self.expr(node.slice)}]}
        if name == 'Annotated' and isinstance(node.slice, ast.Tuple):
            of, *marks = node.slice.elts
            held = {'is': 'list', 'items': [self.expr(one) for one in marks]}
            return {'is': 'object', 'entries': [{'name': 'type', 'value': self.expr(of)}, {'name': 'marks', 'value': held}]}
        if isinstance(node.slice, ast.Slice):
            return {'is': 'other', 'parts': [self.expr(node.value)]}
        return {'is': 'item', 'of': self.expr(node.value), 'at': self.expr(node.slice)}

    def of_Call(self, node):
        of = node.func
        # what it is of between brackets says nothing of what is called: Factory[Store](…)
        if isinstance(of, ast.Subscript) and last(of)[:1].isupper():
            of = of.value
        args = [{'value': self.expr(one.value), 'spread': True} if isinstance(one, ast.Starred) else {'value': self.expr(one)}
                for one in node.args]
        for one in node.keywords:
            args.append({'value': self.expr(one.value), **({'spread': True} if one.arg is None else {'name': one.arg})})
        return {'is': 'call', 'of': self.expr(of), 'args': args}

    def many(self, node):
        if any(isinstance(one, ast.Starred) for one in node.elts):
            return {'is': 'other', 'parts': [self.expr(one.value if isinstance(one, ast.Starred) else one) for one in node.elts]}
        return {'is': 'list', 'items': [self.expr(one) for one in node.elts]}

    of_List = of_Tuple = of_Set = many

    def of_Dict(self, node):
        entries = []
        for key, value in zip(node.keys, node.values):
            if key is None:
                entries.append({'value': self.expr(value), 'spread': True})
            elif isinstance(key, ast.Constant):
                entries.append({'name': str(key.value), 'value': self.expr(value)})
            elif isinstance(key, ast.Attribute):
                entries.append({'name': key.attr, 'value': self.expr(value)})
            else:
                return {'is': 'other', 'parts': [self.expr(one) for one in node.values]}
        return {'is': 'object', 'entries': entries}

    def each(self, node):
        """[made(one) for one in all]: what is made of each of them."""
        first = node.generators[0]
        names = [one.id for one in ast.walk(first.target) if isinstance(one, ast.Name)]
        elt = node.value if isinstance(node, ast.DictComp) else node.elt
        fn = {'name': '', 'params': [{'name': one} for one in names], 'body': [{'is': 'give', 'of': self.expr(elt)}]}
        return {'is': 'call', 'of': {'is': 'member', 'of': self.expr(first.iter), 'name': 'map'},
                'args': [{'value': {'is': 'function', 'of': fn}}]}

    of_ListComp = of_SetComp = of_GeneratorExp = of_DictComp = each

    def of_Lambda(self, node):
        fn = self.function(node.args, [{'is': 'give', 'of': self.expr(node.body)}], '')
        return {'is': 'function', 'of': fn}

    def of_IfExp(self, node):
        return {'is': 'choose', 'arms': [{'when': self.expr(node.test), 'gives': self.expr(node.body)},
                                         {'gives': self.expr(node.orelse)}]}

    def of_BoolOp(self, node):
        how = 'and' if isinstance(node.op, ast.And) else 'or'
        made = self.expr(node.values[0])
        for one in node.values[1:]:
            made = {'is': how, 'left': made, 'right': self.expr(one)}
        return made

    def of_UnaryOp(self, node):
        if isinstance(node.op, ast.Not):
            return {'is': 'not', 'of': self.expr(node.operand)}
        if isinstance(node.operand, ast.Constant):
            return {'is': 'known', 'value': said(node)}
        return {'is': 'other', 'parts': [self.expr(node.operand)]}

    def of_Compare(self, node):
        how = {'Eq': ('same', 0), 'Is': ('same', 0), 'NotEq': ('same', 1), 'IsNot': ('same', 1), 'In': ('among', 0),
               'NotIn': ('among', 1)}.get(type(node.ops[0]).__name__)
        sides = [self.expr(node.left), *(self.expr(one) for one in node.comparators)]
        if how is None or len(sides) != 2:
            return {'is': 'other', 'parts': sides}
        made = {'is': how[0], 'left': sides[0], 'right': sides[1], 'code': said(node), 'line': node.lineno}
        return {'is': 'not', 'of': made} if how[1] else made

    def of_NamedExpr(self, node):
        return {'is': 'block', 'body': [{'is': 'set', 'target': self.expr(node.target), 'to': self.expr(node.value)},
                                        {'is': 'give', 'of': self.expr(node.target)}]}

    def of_Await(self, node):
        return self.expr(node.value)

    def of_Yield(self, node):
        return self.expr(node.value) if node.value else {'is': 'known', 'value': 'null'}

    # ---- steps
`;

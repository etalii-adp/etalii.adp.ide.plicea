/* The colors of the Python files in the text editor: those of IntelliJ IDEA with its Python support
   (library-color-schemes; the keys are those of its PyHighlighter). What a name is told by what stands around it, as `def`
   before it: what only the language service knows of it is not. */
import { colorsFor } from '../../../../libraries/library-color-schemes/0.0.1/client/public';
import { named } from '../tool';

const KEYWORDS =
  'False|None|True|and|as|assert|async|await|break|class|continue|def|del|elif|else|except|finally|for|from|global|if|import|in|is|lambda|nonlocal|not|or|pass|raise|return|try|while|with|yield';
const BUILTINS =
  'abs|all|any|ascii|bin|bool|breakpoint|bytearray|bytes|callable|chr|classmethod|compile|complex|delattr|dict|dir|divmod|enumerate|eval|exec|filter|float|format|frozenset|getattr|globals|hasattr|hash|help|hex|id|input|int|isinstance|issubclass|iter|len|list|locals|map|max|memoryview|min|next|object|oct|open|ord|pow|print|property|range|repr|reversed|round|set|setattr|slice|sorted|staticmethod|str|sum|super|tuple|type|vars|zip|BaseException|Exception|ArithmeticError|AssertionError|AttributeError|EOFError|FileNotFoundError|ImportError|IndexError|KeyError|KeyboardInterrupt|LookupError|NameError|NotImplementedError|OSError|OverflowError|PermissionError|RuntimeError|StopIteration|SyntaxError|TimeoutError|TypeError|UnicodeError|ValueError|ZeroDivisionError|NotImplemented|Ellipsis';

const ESCAPES = [
  {
    match: /\\(?:[abfnrtv\\'"\n]|x[\da-fA-F]{2}|[0-7]{1,3}|N\{[^}\n]*\}|u[\da-fA-F]{4}|U[\da-fA-F]{8})/,
    as: 'PY.VALID_STRING_ESCAPE',
  },
  { match: /\\(?:x|N|u|U)/, as: 'PY.INVALID_STRING_ESCAPE' },
] as const;
const CODE = [
  { match: /#.*/, as: 'PY.LINE_COMMENT' },
  /* a text on a line of its own is the documentation of what it is in */
  {
    match: /(^[ \t]*)([rRuU]?"""(?:[^"]|"(?!""))*(?:""")?|[rRuU]?'''(?:[^']|'(?!''))*(?:''')?)/,
    as: ['', 'PY.DOC_COMMENT'],
  },
  {
    match: /\b(?:[bB][rR]|[rR][bB])(?:"[^"\n]*"?|'[^'\n]*'?)|\b[bB](?:"(?:[^"\\\n]|\\.)*"?|'(?:[^'\\\n]|\\.)*'?)/,
    as: 'PY.STRING.B',
  },
  { match: /\b[rR](?:"""(?:[^"]|"(?!""))*(?:""")?|"[^"\n]*"?|'[^'\n]*'?)/, as: 'PY.STRING.U' },
  { match: /\b[fFtT][rR]?"""/, as: 'PY.STRING.U', to: 'long-f' },
  { match: /\b[fFtT][rR]?"/, as: 'PY.STRING.U', to: 'double-f' },
  { match: /\b[fFtT][rR]?'/, as: 'PY.STRING.U', to: 'single-f' },
  { match: /"""/, as: 'PY.STRING.U', to: 'long' },
  { match: /'''/, as: 'PY.STRING.U', to: 'long-single' },
  { match: /"/, as: 'PY.STRING.U', to: 'double' },
  { match: /'/, as: 'PY.STRING.U', to: 'single' },
  {
    match: /\b(?:0[xX][\da-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|\d[\d_]*(?:\.[\d_]*)?(?:[eE][+-]?\d+)?[jJ]?)/,
    as: 'PY.NUMBER',
  },
  { match: /(^[ \t]*)(@[\w.]+)/, as: ['', 'PY.DECORATOR'] },
  { match: /(\bdef)(\s+)(__\w+__)/, as: ['PY.KEYWORD', '', 'PY.PREDEFINED_DEFINITION'] },
  { match: /(\bdef)(\s+)(\w+)/, as: ['PY.KEYWORD', '', 'PY.FUNC_DEFINITION'] },
  { match: /(\bclass)(\s+)(\w+)/, as: ['PY.KEYWORD', '', 'PY.CLASS_DEFINITION'] },
  /* words that are keywords only where a statement begins with them */
  { match: /(^[ \t]*)(match|case|type)(?=\s+[^\s=:.,()].*[:=])/, as: ['', 'PY.KEYWORD'] },
  { match: /\b__\w+__\b/, as: 'PY.PREDEFINED_USAGE' },
  { match: /(\.)([A-Za-z_]\w*)(?=\()/, as: ['PY.DOT', 'PY.METHOD_CALL'] },
  { match: /(\.)([A-Za-z_]\w*)/, as: ['PY.DOT', 'PY.IDENTIFIER'] },
  { match: /\b[A-Za-z_]\w*(?==[^=\s])/, as: 'PY.KEYWORD_ARGUMENT' },
  {
    match: /\b[A-Za-z_]\w*(?=\()/,
    words: { 'PY.KEYWORD': KEYWORDS, 'PY.BUILTIN_NAME': BUILTINS },
    as: 'PY.FUNCTION_CALL',
  },
  {
    match: /[A-Za-z_]\w*/,
    words: { 'PY.KEYWORD': KEYWORDS, 'PY.BUILTIN_NAME': BUILTINS, 'PY.SELF_PARAMETER': 'self|cls' },
    as: 'PY.IDENTIFIER',
  },
  { match: /[()]/, as: 'PY.PARENTHS' },
  { match: /[[\]]/, as: 'PY.BRACKETS' },
  { match: /,/, as: 'PY.COMMA' },
  { match: /\./, as: 'PY.DOT' },
  { match: /[-+*/%=<>!&|^~@:;]+/, as: 'PY.OPERATION_SIGN' },
] as const;
const FIELD = { match: /\{(?!\{)/, as: 'PY.BRACES', to: 'within' } as const;
const DOUBLED = { match: /\{\{|\}\}/, as: 'PY.STRING.U' } as const;
const text = (end: RegExp, line: boolean, fields: boolean) => ({
  rest: 'PY.STRING.U',
  rules: [
    ...ESCAPES,
    ...(fields ? [DOUBLED, FIELD] : []),
    { match: end, as: 'PY.STRING.U', back: true as const },
    ...(line ? [{ match: /$/, back: true as const }] : []),
  ],
});

export const colors = colorsFor({
  name: named.name,
  elements: [
    ['PY.KEYWORD', 'Keyword', 'DEFAULT_KEYWORD'],
    ['PY.CLASS_DEFINITION', 'Class definition', 'DEFAULT_CLASS_NAME'],
    ['PY.DECORATOR', 'Decorator', 'DEFAULT_METADATA'],
    ['PY.FUNC_DEFINITION', 'Functions//Function definition', 'DEFAULT_FUNCTION_DECLARATION'],
    ['PY.FUNCTION_CALL', 'Functions//Function call', 'DEFAULT_FUNCTION_CALL'],
    ['PY.METHOD_CALL', 'Functions//Method call', 'PY.FUNCTION_CALL'],
    ['PY.PREDEFINED_DEFINITION', 'Special names//Definition', 'PY.FUNC_DEFINITION'],
    ['PY.PREDEFINED_USAGE', 'Special names//Usage', 'DEFAULT_PREDEFINED_SYMBOL'],
    ['PY.BUILTIN_NAME', 'Built-in name', 'DEFAULT_PREDEFINED_SYMBOL'],
    ['PY.SELF_PARAMETER', 'Parameters//self', 'DEFAULT_PARAMETER'],
    ['PY.KEYWORD_ARGUMENT', 'Parameters//Keyword argument', 'DEFAULT_PARAMETER'],
    ['PY.IDENTIFIER', 'Name', 'DEFAULT_IDENTIFIER'],
    ['PY.NUMBER', 'Number', 'DEFAULT_NUMBER'],
    ['PY.STRING.U', 'String//Text (Unicode)', 'DEFAULT_STRING'],
    ['PY.STRING.B', 'String//Binary (bytes)', 'DEFAULT_STRING'],
    ['PY.VALID_STRING_ESCAPE', 'String//Valid escape sequence', 'DEFAULT_VALID_STRING_ESCAPE'],
    ['PY.INVALID_STRING_ESCAPE', 'String//Invalid escape sequence', 'DEFAULT_INVALID_STRING_ESCAPE'],
    ['PY.LINE_COMMENT', 'Comments//Line comment', 'DEFAULT_LINE_COMMENT'],
    ['PY.DOC_COMMENT', 'Comments//Docstring', 'DEFAULT_DOC_COMMENT'],
    ['PY.PARENTHS', 'Braces and Operators//Parentheses', 'DEFAULT_PARENTHS'],
    ['PY.BRACKETS', 'Braces and Operators//Brackets', 'DEFAULT_BRACKETS'],
    ['PY.BRACES', 'Braces and Operators//Braces', 'DEFAULT_BRACES'],
    ['PY.COMMA', 'Braces and Operators//Comma', 'DEFAULT_COMMA'],
    ['PY.DOT', 'Braces and Operators//Dot', 'DEFAULT_DOT'],
    ['PY.OPERATION_SIGN', 'Braces and Operators//Operator sign', 'DEFAULT_OPERATION_SIGN'],
  ],
  grammar: {
    start: { rules: [...CODE, { match: /[{}]/, as: 'PY.BRACES' }] },
    /* what is written between { and } in an f-string */
    within: {
      rules: [...CODE, { match: /\{/, as: 'PY.BRACES', to: 'within' }, { match: /\}/, as: 'PY.BRACES', back: true }],
    },
    long: text(/"""/, false, false),
    'long-single': text(/'''/, false, false),
    double: text(/"/, true, false),
    single: text(/'/, true, false),
    'long-f': text(/"""/, false, true),
    'double-f': text(/"/, true, true),
    'single-f': text(/'/, true, true),
  },
  sample: `import store

# the meters
@store.tracked
class Meter(object):
    """The readings of a meter."""
    raw = b"\\x01"

    def __init__(self, name: str, unit="kWh"):
        self.name = name + "\\n \\u"
        self.values = {1: [2.5, 3]}

    def total(self):
        rows = load(self.name, limit=10)
        return f"{sum(rows.values())} kWh"

if __name__ == "__main__":
    print(Meter("north").total())`,
});

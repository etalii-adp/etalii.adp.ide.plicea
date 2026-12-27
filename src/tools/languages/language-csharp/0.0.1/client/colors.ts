/* The colors of the C# files in the text editor. IntelliJ IDEA has no support of its own for C#: it shows such a file by
   its TextMate grammar, whose names it gives the colors every language has (its TextMateDefaultColorsProvider), and so are
   they here (library-color-schemes). */
import {
  blockComment,
  colorsFor,
  lineComment,
  number,
  signs,
} from '../../../../libraries/library-color-schemes/0.0.1/client/public';
import { named } from '../tool';

const KEYWORDS =
  'abstract|add|allows|and|as|async|await|base|bool|break|byte|case|catch|char|checked|class|const|continue|decimal|default|delegate|do|double|dynamic|else|enum|event|explicit|extern|file|finally|fixed|float|for|foreach|get|global|goto|if|implicit|in|init|int|interface|internal|is|lock|long|managed|nameof|namespace|new|nint|not|notnull|nuint|object|operator|or|out|override|params|partial|private|protected|public|readonly|record|ref|remove|required|return|sbyte|scoped|sealed|set|short|sizeof|stackalloc|static|string|struct|switch|this|throw|try|typeof|uint|ulong|unchecked|unmanaged|unsafe|ushort|using|var|virtual|void|volatile|when|where|while|with|yield';

const ESCAPE = {
  match: /\\(?:['"\\0abefnrtv]|x[\da-fA-F]{1,4}|u[\da-fA-F]{4}|U[\da-fA-F]{8})/,
  as: 'DEFAULT_VALID_STRING_ESCAPE',
} as const;
const HOLE = { match: /\{(?!\{)/, as: 'DEFAULT_BRACES', to: 'within' } as const;
const DOUBLED = { match: /\{\{|\}\}/, as: 'DEFAULT_VALID_STRING_ESCAPE' } as const;
const CODE = [
  { match: /\/\/\/(?!\/)/, as: 'DEFAULT_DOC_COMMENT', to: 'doc' },
  lineComment('DEFAULT_LINE_COMMENT'),
  blockComment('DEFAULT_BLOCK_COMMENT'),
  { match: /(^[ \t]*)(#[ \t]*\w+)/, as: ['', 'DEFAULT_KEYWORD'] },
  { match: /(?<!\$)\$+"""(?:[^"]|"(?!""))*(?:"""+)?|"""(?:[^"]|"(?!""))*(?:"""+)?/, as: 'DEFAULT_STRING' },
  { match: /@"(?:[^"]|"")*"?/, as: 'DEFAULT_STRING' },
  { match: /\$@"|@\$"/, as: 'DEFAULT_STRING', to: 'verbatim' },
  { match: /\$"/, as: 'DEFAULT_STRING', to: 'interpolated' },
  { match: /"/, as: 'DEFAULT_STRING', to: 'text' },
  { match: /'(?:\\[^\n']+|\\'|[^\\'\n])'/, as: 'DEFAULT_STRING' },
  number('DEFAULT_NUMBER'),
  /* an attribute: a [ that begins a line, or comes after another or a ( */
  {
    match:
      /(^[ \t]*|(?<=[\](,][ \t]?))(\[)((?:(?:assembly|return|field|property|param|method|type)\s*:\s*)?)([A-Z][\w.]*)(?=[\](,])/,
    as: ['', 'DEFAULT_BRACKETS', 'DEFAULT_KEYWORD', 'DEFAULT_CLASS_NAME'],
  },
  {
    match: /(\b(?:class|struct|interface|enum|record(?:\s+(?:class|struct))?))(\s+)([A-Za-z_]\w*)/,
    as: ['DEFAULT_KEYWORD', '', 'DEFAULT_CLASS_NAME'],
  },
  {
    match: /(\bnew)(\s+)([A-Z]\w*)/,
    as: ['DEFAULT_KEYWORD', '', 'DEFAULT_CLASS_NAME'],
  },
  {
    match: /\b[A-Za-z_]\w*(?=(?:<[\w\s,.?[\]<>]*>)?\s*\()/,
    words: { DEFAULT_KEYWORD: KEYWORDS },
    as: 'DEFAULT_FUNCTION_DECLARATION',
  },
  {
    match: /[A-Z]\w*/,
    as: 'DEFAULT_CLASS_NAME',
  },
  {
    match: /[A-Za-z_@]\w*/,
    words: { DEFAULT_CONSTANT: 'true|false|null', DEFAULT_KEYWORD: KEYWORDS },
    as: 'DEFAULT_LOCAL_VARIABLE',
  },
] as const;
const SIGNS = signs({
  braces: 'DEFAULT_BRACES',
  brackets: 'DEFAULT_BRACKETS',
  parentheses: 'DEFAULT_PARENTHS',
  comma: 'DEFAULT_COMMA',
  dot: 'DEFAULT_DOT',
  semicolon: 'DEFAULT_SEMICOLON',
  operator: 'DEFAULT_OPERATION_SIGN',
});

export const colors = colorsFor({
  name: named.name,
  elements: [
    ['DEFAULT_KEYWORD', 'Keyword'],
    ['DEFAULT_CONSTANT', 'Constant'],
    ['DEFAULT_CLASS_NAME', 'Class name'],
    ['DEFAULT_FUNCTION_DECLARATION', 'Function'],
    ['DEFAULT_LOCAL_VARIABLE', 'Variable'],
    ['DEFAULT_NUMBER', 'Number'],
    ['DEFAULT_STRING', 'String//String text'],
    ['DEFAULT_VALID_STRING_ESCAPE', 'String//Valid escape sequence'],
    ['DEFAULT_INVALID_STRING_ESCAPE', 'String//Invalid escape sequence'],
    ['DEFAULT_LINE_COMMENT', 'Comments//Line comment'],
    ['DEFAULT_BLOCK_COMMENT', 'Comments//Block comment'],
    ['DEFAULT_DOC_COMMENT', 'Comments//Doc comment'],
    ['DEFAULT_DOC_COMMENT_TAG', 'Comments//Doc comment tag'],
    ['DEFAULT_BRACES', 'Braces and Operators//Braces'],
    ['DEFAULT_BRACKETS', 'Braces and Operators//Brackets'],
    ['DEFAULT_PARENTHS', 'Braces and Operators//Parentheses'],
    ['DEFAULT_COMMA', 'Braces and Operators//Comma'],
    ['DEFAULT_DOT', 'Braces and Operators//Dot'],
    ['DEFAULT_SEMICOLON', 'Braces and Operators//Semicolon'],
    ['DEFAULT_OPERATION_SIGN', 'Braces and Operators//Operator sign'],
  ],
  grammar: {
    start: { rules: [...CODE, ...SIGNS] },
    /* what is written between { and } in a text */
    within: {
      rules: [
        ...CODE,
        { match: /\{/, as: 'DEFAULT_BRACES', to: 'within' },
        { match: /\}/, as: 'DEFAULT_BRACES', back: true },
        ...SIGNS,
      ],
    },
    doc: {
      rest: 'DEFAULT_DOC_COMMENT',
      rules: [
        { match: /<[^<>\n]*>/, as: 'DEFAULT_DOC_COMMENT_TAG' },
        { match: /$/, back: true },
      ],
    },
    text: {
      rest: 'DEFAULT_STRING',
      rules: [
        ESCAPE,
        { match: /\\./, as: 'DEFAULT_INVALID_STRING_ESCAPE' },
        { match: /"/, as: 'DEFAULT_STRING', back: true },
        { match: /$/, back: true },
      ],
    },
    interpolated: {
      rest: 'DEFAULT_STRING',
      rules: [
        ESCAPE,
        { match: /\\./, as: 'DEFAULT_INVALID_STRING_ESCAPE' },
        DOUBLED,
        HOLE,
        { match: /"/, as: 'DEFAULT_STRING', back: true },
        { match: /$/, back: true },
      ],
    },
    verbatim: {
      rest: 'DEFAULT_STRING',
      rules: [
        { match: /""/, as: 'DEFAULT_VALID_STRING_ESCAPE' },
        DOUBLED,
        HOLE,
        { match: /"/, as: 'DEFAULT_STRING', back: true },
      ],
    },
  },
  sample: `using System;

/// <summary>The readings of a meter.</summary>
[Serializable]
public sealed class Meter(string name)
{
    private readonly int[] _values = { 1, 2 };

    /* what they come to */
    public decimal Total(bool rounded = true)
    {
        var sum = _values.Sum() * 1.5m; // so far
        Console.WriteLine($"{name}: {sum} kWh\\n");
        return rounded ? Math.Round(sum) : Parse("C:\\data\\q");
    }
}`,
});

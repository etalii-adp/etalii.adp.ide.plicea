/* The colors of the tool descriptions in the text editor. IntelliJ IDEA does not know the ADP tool language: its texts
   have the colors that every language of IntelliJ IDEA shares (library-color-schemes), each word by what ADP's own
   highlighting of the language (specifications/atd/highlighting in etalii.adp) says it is. */
import { blockComment, colorsFor } from '../../../../libraries/library-color-schemes/0.0.1/client/public';
import { named } from '../tool';

/* the words of the language, as its grammar has them */
const WORDS =
  'continue|return|break|limit|while|else|fail|for|let|var|if|in|compartment|constraints|coordinates|persistence|unavailable|capability|constraint|references|algorithm|attribute|editLabel|hierarchy|highlight|operation|recursion|valueType|viewpoint|behavior|complete|contains|datatype|defaults|designer|document|notation|openForm|readonly|relation|reparent|required|requires|sections|severity|snapping|template|binding|builtin|columns|confirm|connect|context|convert|default|diagram|element|enabled|entries|extends|filters|grammar|message|ordered|outline|preview|reorder|section|surface|toolbox|variant|version|before|canvas|claims|create|delete|editor|family|header|import|insert|labels|layout|levels|lookup|marker|notify|parent|plugin|reason|record|remove|resize|retype|reveal|select|source|system|target|tokens|widths|within|after|badge|block|cells|check|child|field|files|group|label|model|notes|param|place|shape|state|style|table|theme|token|unset|views|axis|body|call|edge|enum|fold|form|from|hook|icon|into|item|line|list|many|move|node|open|part|port|rows|rule|size|slot|text|tool|view|when|with|atd|doc|fix|mid|set|as|at|by|fn|id|of|on|to';

export const colors = colorsFor({
  name: named.name,
  elements: [
    ['DEFAULT_KEYWORD', 'Keyword'],
    ['DEFAULT_CONSTANT', 'Constant'],
    ['ATD.PROPERTY_NAME', 'Property name', 'DEFAULT_INSTANCE_FIELD'],
    ['DEFAULT_CLASS_REFERENCE', 'Tool and capability'],
    ['DEFAULT_METADATA', 'Version of a capability'],
    ['DEFAULT_INSTANCE_FIELD', 'References//Attribute'],
    ['DEFAULT_STATIC_FIELD', 'References//Token'],
    ['DEFAULT_PARAMETER', 'References//Parameter'],
    ['DEFAULT_IDENTIFIER', 'Name'],
    ['DEFAULT_NUMBER', 'Number'],
    ['DEFAULT_STRING', 'String//String text'],
    ['DEFAULT_VALID_STRING_ESCAPE', 'String//Escape sequence'],
    ['DEFAULT_LINE_COMMENT', 'Comments//Line comment'],
    ['DEFAULT_BLOCK_COMMENT', 'Comments//Block comment'],
    ['DEFAULT_DOC_COMMENT', 'Comments//Doc comment'],
    ['DEFAULT_BRACES', 'Braces and Operators//Braces'],
    ['DEFAULT_BRACKETS', 'Braces and Operators//Brackets'],
    ['DEFAULT_PARENTHS', 'Braces and Operators//Parentheses'],
    ['DEFAULT_COMMA', 'Braces and Operators//Comma'],
    ['DEFAULT_DOT', 'Braces and Operators//Dot'],
    ['DEFAULT_OPERATION_SIGN', 'Braces and Operators//Operator sign'],
  ],
  grammar: {
    start: {
      rules: [
        blockComment('DEFAULT_BLOCK_COMMENT'),
        { match: /\/\/\/.*/, as: 'DEFAULT_DOC_COMMENT' },
        { match: /\/\/.*/, as: 'DEFAULT_LINE_COMMENT' },
        {
          match: /\b[rR][bB]?(?:"""(?:[^"]|"(?!""))*(?:""")?|"[^"\n]*"?|'[^'\n]*'?)/,
          as: 'DEFAULT_STRING',
        },
        { match: /"""/, as: 'DEFAULT_STRING', to: 'long' },
        { match: /'''/, as: 'DEFAULT_STRING', to: 'long-single' },
        { match: /"/, as: 'DEFAULT_STRING', to: 'double' },
        { match: /'/, as: 'DEFAULT_STRING', to: 'single' },
        { match: /\b\w[\w.-]*\/\w[\w.-]*/, as: 'DEFAULT_CLASS_REFERENCE' },
        { match: /@[~^<>=*\d][^\s{}]*/, as: 'DEFAULT_METADATA' },
        { match: /@[A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*/, as: 'DEFAULT_INSTANCE_FIELD' },
        { match: /\$[A-Za-z_][\w-]*(?:\.[A-Za-z_][\w-]*)*/, as: 'DEFAULT_STATIC_FIELD' },
        { match: /#[A-Za-z_]\w*/, as: 'DEFAULT_PARAMETER' },
        { match: /\b(?:0x[\da-fA-F]+[uU]?|\d+(?:\.\d+)?(?:[eE][+-]?\d+|px|mm|in|em|%|[uU])?)/, as: 'DEFAULT_NUMBER' },
        { match: /\b[A-Za-z_][\w-]*(?:\.[A-Za-z_][\w-]*)*(?=[ \t]*:(?!:))/, as: 'ATD.PROPERTY_NAME' },
        {
          match: /[A-Za-z_]\w*(?:-\w+)*/,
          words: { DEFAULT_CONSTANT: 'true|false|null', DEFAULT_KEYWORD: WORDS },
          as: 'DEFAULT_IDENTIFIER',
        },
        { match: /[{}]/, as: 'DEFAULT_BRACES' },
        { match: /[[\]]/, as: 'DEFAULT_BRACKETS' },
        { match: /[()]/, as: 'DEFAULT_PARENTHS' },
        { match: /,/, as: 'DEFAULT_COMMA' },
        { match: /\./, as: 'DEFAULT_DOT' },
        { match: /[-+*/%!<>=?|~&:]+/, as: 'DEFAULT_OPERATION_SIGN' },
      ],
    },
    long: {
      rest: 'DEFAULT_STRING',
      rules: [
        { match: /\\[\s\S]/, as: 'DEFAULT_VALID_STRING_ESCAPE' },
        { match: /"""/, as: 'DEFAULT_STRING', back: true },
      ],
    },
    'long-single': {
      rest: 'DEFAULT_STRING',
      rules: [
        { match: /\\[\s\S]/, as: 'DEFAULT_VALID_STRING_ESCAPE' },
        { match: /'''/, as: 'DEFAULT_STRING', back: true },
      ],
    },
    double: {
      rest: 'DEFAULT_STRING',
      rules: [
        { match: /\\./, as: 'DEFAULT_VALID_STRING_ESCAPE' },
        { match: /"/, as: 'DEFAULT_STRING', back: true },
        { match: /$/, back: true },
      ],
    },
    single: {
      rest: 'DEFAULT_STRING',
      rules: [
        { match: /\\./, as: 'DEFAULT_VALID_STRING_ESCAPE' },
        { match: /'/, as: 'DEFAULT_STRING', back: true },
        { match: /$/, back: true },
      ],
    },
  },
  sample: `/// A map of meters.
diagram example/meters {
  // what it needs
  capability adp/layout @^1.0 {
    spacing: 24px
  }
  /* its elements */
  element Meter {
    label: "Meter\\n"
    readonly: true
    size: 120, 40
    fill: $theme.accent
    fn total(#unit) { return @values.sum + 1 }
    rows: [north, meters[0].name]
  }
}`,
});

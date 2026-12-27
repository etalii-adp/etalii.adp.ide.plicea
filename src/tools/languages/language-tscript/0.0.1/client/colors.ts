/* The colors of the TypeScript and JavaScript files in the text editor: those of IntelliJ IDEA (library-color-schemes).
   TypeScript's keys there fall back to those of JavaScript. Its support of them is not among its published sources, so
   that is told from the names of the keys and from what its schemes say. What a name is told by what stands around it,
   as `class` before it: what only a compiler knows of it is not. */
import {
  blockComment,
  colorsFor,
  lineComment,
  number,
  signs,
  type ColorElement,
} from '../../../../libraries/library-color-schemes/0.0.1/client/public';
import { named } from '../tool';

/* the keys TypeScript shares with JavaScript: what each is called, and the one every language has that it ends at */
const SHARED: ReadonlyArray<readonly [name: string, label: string, end: string]> = [
  ['KEYWORD', 'Keyword', 'KEYWORD'],
  ['CLASS', 'Classes and types//Class', 'CLASS_NAME'],
  ['INTERFACE', 'Classes and types//Interface', 'INTERFACE_NAME'],
  ['TYPE_ALIAS', 'Classes and types//Type alias', 'CLASS_NAME'],
  ['PRIMITIVE_TYPE', 'Classes and types//Primitive type', 'KEYWORD'],
  ['DECORATOR', 'Decorator', 'METADATA'],
  ['MODULE_NAME', 'Module name', 'IDENTIFIER'],
  ['GLOBAL_FUNCTION', 'Functions//Function declaration', 'FUNCTION_DECLARATION'],
  ['FUNCTION_CALL', 'Functions//Function call', 'FUNCTION_CALL'],
  ['INSTANCE_MEMBER_FUNCTION', 'Functions//Member function', 'INSTANCE_METHOD'],
  ['FUNCTION_ARROW', 'Functions//Arrow', 'OPERATION_SIGN'],
  ['GLOBAL_VARIABLE', 'Variables//Global variable', 'GLOBAL_VARIABLE'],
  ['LOCAL_VARIABLE', 'Variables//Local variable', 'LOCAL_VARIABLE'],
  ['INSTANCE_MEMBER_VARIABLE', 'Variables//Member variable', 'INSTANCE_FIELD'],
  ['IDENTIFIER', 'Variables//Other name', 'IDENTIFIER'],
  ['NUMBER', 'Number', 'NUMBER'],
  ['STRING', 'String//String text', 'STRING'],
  ['VALID_STRING_ESCAPE', 'String//Valid escape sequence', 'VALID_STRING_ESCAPE'],
  ['INVALID_STRING_ESCAPE', 'String//Invalid escape sequence', 'INVALID_STRING_ESCAPE'],
  ['REGEXP', 'Regular expression', 'STRING'],
  ['LINE_COMMENT', 'Comments//Line comment', 'LINE_COMMENT'],
  ['BLOCK_COMMENT', 'Comments//Block comment', 'BLOCK_COMMENT'],
  ['DOC_COMMENT', 'Comments//Doc comment', 'DOC_COMMENT'],
  ['DOC_TAG', 'Comments//Doc comment tag', 'DOC_COMMENT_TAG'],
  ['BRACES', 'Braces and Operators//Braces', 'BRACES'],
  ['BRACKETS', 'Braces and Operators//Brackets', 'BRACKETS'],
  ['PARENTHS', 'Braces and Operators//Parentheses', 'PARENTHS'],
  ['COMMA', 'Braces and Operators//Comma', 'COMMA'],
  ['DOT', 'Braces and Operators//Dot', 'DOT'],
  ['SEMICOLON', 'Braces and Operators//Semicolon', 'SEMICOLON'],
  ['OPERATION_SIGN', 'Braces and Operators//Operator sign', 'OPERATION_SIGN'],
];

/* how a text is escaped, in quotes of any kind */
const ESCAPES = [
  { match: /\\(?:x[\da-fA-F]{2}|u[\da-fA-F]{4}|u\{[\da-fA-F]{1,6}\}|[^xu]|\n)/, as: 'TS.VALID_STRING_ESCAPE' },
  { match: /\\./, as: 'TS.INVALID_STRING_ESCAPE' },
] as const;

const CODE = [
  { match: /\/\*\*(?!\/)/, as: 'TS.DOC_COMMENT', to: 'doc' },
  lineComment('TS.LINE_COMMENT'),
  blockComment('TS.BLOCK_COMMENT'),
  { match: /"/, as: 'TS.STRING', to: 'double' },
  { match: /'/, as: 'TS.STRING', to: 'single' },
  { match: /`/, as: 'TS.STRING', to: 'template' },
  /* a / begins a regular expression where no value stands before it */
  {
    match: /(?<=[=(,:;!&|?{}[>]\s?|^\s{0,80}|\breturn )\/(?![*/])(?:[^\\/[\n]|\\.|\[(?:[^\]\\\n]|\\.)*\])+\/[a-z]*/,
    as: 'TS.REGEXP',
  },
  number('TS.NUMBER'),
  { match: /@[A-Za-z_$][\w$]*/, as: 'TS.DECORATOR' },
  /* the tags of JSX: a < with no value before it, and the name of the tag right after it */
  { match: /(?<![\w)\]$])(<\/?)([a-z][\w.-]*)(?=[\s/>])/, as: ['TS.OPERATION_SIGN', 'HTML_TAG_NAME'] },
  { match: /(\bclass)(\s+)([A-Za-z_$][\w$]*)/, as: ['TS.KEYWORD', '', 'TS.CLASS'] },
  { match: /(\bnew)(\s+)([A-Z][\w$]*)/, as: ['TS.KEYWORD', '', 'TS.CLASS'] },
  { match: /(\benum)(\s+)([A-Za-z_$][\w$]*)/, as: ['TS.KEYWORD', '', 'TS.CLASS'] },
  { match: /(\binterface)(\s+)([A-Za-z_$][\w$]*)/, as: ['TS.KEYWORD', '', 'TS.INTERFACE'] },
  { match: /(\btype)(\s+)([A-Za-z_$][\w$]*)(?=\s*(?:<[^=]*>\s*)?=)/, as: ['TS.KEYWORD', '', 'TS.TYPE_ALIAS'] },
  { match: /(\b(?:namespace|module))(\s+)([A-Za-z_$][\w$.]*)(?=\s*\{)/, as: ['TS.KEYWORD', '', 'TS.MODULE_NAME'] },
  { match: /(\bfunction)(\s+|\s*\*\s*)([A-Za-z_$][\w$]*)/, as: ['TS.KEYWORD', '', 'TS.GLOBAL_FUNCTION'] },
  {
    match: /(^(?:export\s+)?)((?:const|let|var))(\s+)([A-Za-z_$][\w$]*)/,
    as: ['TS.KEYWORD', 'TS.KEYWORD', '', 'TS.GLOBAL_VARIABLE'],
  },
  { match: /(\b(?:const|let|var))(\s+)([A-Za-z_$][\w$]*)/, as: ['TS.KEYWORD', '', 'TS.LOCAL_VARIABLE'] },
  { match: /=>/, as: 'TS.FUNCTION_ARROW' },
  { match: /(\??\.)(#?[A-Za-z_$][\w$]*)(?=\s*(?:<[^<>()\n]*>)?\()/, as: ['TS.DOT', 'TS.INSTANCE_MEMBER_FUNCTION'] },
  { match: /(\??\.)(#?[A-Za-z_$][\w$]*)/, as: ['TS.DOT', 'TS.INSTANCE_MEMBER_VARIABLE'] },
  /* a method of a class or an object: a name at the start of a line, its parameters and what it is made of */
  {
    match:
      /(?<=^\s{1,80}(?:(?:public|private|protected|static|override|async|get|set)\s)*)(?!if\b|for\b|while\b|switch\b|catch\b|function\b|return\b|constructor\b)[A-Za-z_$][\w$]*(?=\([^()\n]*\)\s*(?::[^{=;\n]+)?\{)/,
    as: 'TS.INSTANCE_MEMBER_FUNCTION',
  },
  {
    match: /(?<=^\s{1,80}(?:(?:public|private|protected|static|readonly)\s)*)[A-Za-z_$][\w$]*(?=\??\s?:)/,
    as: 'TS.INSTANCE_MEMBER_VARIABLE',
  },
  {
    match: /(?<![\w$])[A-Za-z_$][\w$]*(?=\()/,
    words: {
      'TS.KEYWORD': 'if|for|while|switch|catch|super|import|return|typeof|function|await|constructor|void|in|of',
    },
    as: 'TS.FUNCTION_CALL',
  },
  {
    match: /[A-Za-z_$][\w$]*/,
    words: {
      'TS.KEYWORD':
        'abstract|as|asserts|async|await|break|case|catch|class|const|constructor|continue|debugger|declare|default|delete|do|else|enum|export|extends|false|finally|for|from|function|get|if|implements|import|in|infer|instanceof|interface|is|keyof|let|namespace|new|null|of|override|private|protected|public|readonly|return|satisfies|set|static|super|switch|this|throw|true|try|type|typeof|undefined|var|while|with|yield',
      'TS.PRIMITIVE_TYPE': 'any|bigint|boolean|never|number|object|string|symbol|unknown|void',
    },
    as: 'TS.IDENTIFIER',
  },
] as const;
const SIGNS = signs({
  braces: 'TS.BRACES',
  brackets: 'TS.BRACKETS',
  parentheses: 'TS.PARENTHS',
  comma: 'TS.COMMA',
  dot: 'TS.DOT',
  semicolon: 'TS.SEMICOLON',
  operator: 'TS.OPERATION_SIGN',
});

export const colors = colorsFor({
  name: named.name,
  elements: [
    ...SHARED.map(([name, label]): ColorElement => [`TS.${name}`, label, `JS.${name}`]),
    ['HTML_TAG_NAME', 'JSX tag name', 'DEFAULT_KEYWORD'],
  ],
  between: SHARED.map(([name, label, end]): ColorElement => [
    `JS.${name}`,
    `JavaScript//${label.replace('//', ': ')}`,
    `DEFAULT_${end}`,
  ]),
  grammar: {
    start: { rules: [...CODE, ...SIGNS] },
    /* what is written between ${ and } in a text */
    within: {
      rules: [
        ...CODE,
        { match: /\{/, as: 'TS.BRACES', to: 'within' },
        { match: /\}/, as: 'TS.BRACES', back: true },
        ...SIGNS,
      ],
    },
    double: {
      rest: 'TS.STRING',
      rules: [...ESCAPES, { match: /"/, as: 'TS.STRING', back: true }, { match: /$/, back: true }],
    },
    single: {
      rest: 'TS.STRING',
      rules: [...ESCAPES, { match: /'/, as: 'TS.STRING', back: true }, { match: /$/, back: true }],
    },
    template: {
      rest: 'TS.STRING',
      rules: [
        ...ESCAPES,
        { match: /`/, as: 'TS.STRING', back: true },
        { match: /\$\{/, as: 'TS.BRACES', to: 'within' },
      ],
    },
    doc: {
      rest: 'TS.DOC_COMMENT',
      rules: [
        { match: /\*\//, as: 'TS.DOC_COMMENT', back: true },
        { match: /@\w+/, as: 'TS.DOC_TAG' },
      ],
    },
  },
  sample: `import { load } from './store';

/**
 * The readings of a meter.
 * @param unit what they are in
 */
@tracked
export class Meter<T> implements Named {
  readonly name: string;
  values = [1, 2.5];

  total(unit = 'kWh'): number {
    const sum = this.values.reduce((all, one) => all + one, 0); // so far
    /* what is shown */
    return load(\`\${sum} \${unit}\\n\`).length;
  }
}
interface Named { }
type Reading = Named | null;
namespace Meters { }

const pattern = /^\\d+$/;
function show(meter: Meter<string>) {
  return <section>{"\\u20AC \\xq"}</section>;
}`,
});

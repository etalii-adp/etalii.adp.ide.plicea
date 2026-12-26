/* The colors of the CSS files in the text editor: those of IntelliJ IDEA (library-color-schemes). Its CSS support is not
   among its published sources, so what each element falls back to is told from what its schemes say and show. */
import { blockComment, colorsFor } from '../../../../libraries/library-color-schemes/0.0.1/client/public';
import { named } from '../tool';

const KEYWORD = { match: /@[\w-]+/, as: 'CSS.KEYWORD' } as const;
const NUMBER = { match: /(?<![\w.])[-+]?(?:\d+(?:\.\d+)?|\.\d+)(?:[a-zA-Z]+\b|%)?/, as: 'CSS.NUMBER' } as const;
const COMMENT = blockComment('CSS.COMMENT');
const STRING = { match: /"(?:[^"\\\n]|\\[\s\S])*"?|'(?:[^'\\\n]|\\[\s\S])*'?/, as: 'CSS.STRING' } as const;
const SIGNS = [
  { match: /[()]/, as: 'CSS.PARENTHESES' },
  { match: /[[\]]/, as: 'CSS.BRACKETS' },
  { match: /,/, as: 'CSS.COMMA' },
  { match: /[-+*/>~=^$|]/, as: 'CSS.OPERATORS' },
] as const;

export const colors = colorsFor({
  name: named.name,
  elements: [
    ['CSS.TAG_NAME', 'Selectors//Tag name', 'HTML_TAG_NAME'],
    ['CSS.IDENT', 'Selectors//Class name', 'HTML_TAG_NAME'],
    ['CSS.HASH', 'Selectors//Id', 'HTML_TAG_NAME'],
    ['CSS.PSEUDO', 'Selectors//Pseudo selector', 'HTML_TAG_NAME'],
    ['CSS.PROPERTY_NAME', 'Property name', 'HTML_ATTRIBUTE_NAME'],
    ['CSS.PROPERTY_VALUE', 'Property value', 'HTML_ATTRIBUTE_VALUE'],
    ['CSS.KEYWORD', 'Keyword', 'DEFAULT_KEYWORD'],
    ['CSS.IMPORTANT', '!important', 'DEFAULT_KEYWORD'],
    ['CSS.FUNCTION', 'Function', 'DEFAULT_FUNCTION_DECLARATION'],
    ['CSS.COLOR', 'Color', 'DEFAULT_NUMBER'],
    ['CSS.NUMBER', 'Number', 'DEFAULT_NUMBER'],
    ['CSS.STRING', 'String', 'DEFAULT_STRING'],
    ['CSS.URL', 'URL', 'DEFAULT_STRING'],
    ['CSS.COMMENT', 'Comment', 'DEFAULT_BLOCK_COMMENT'],
    ['CSS.BRACES', 'Braces and Operators//Braces', 'DEFAULT_BRACES'],
    ['CSS.PARENTHESES', 'Braces and Operators//Parentheses', 'DEFAULT_PARENTHS'],
    ['CSS.BRACKETS', 'Braces and Operators//Brackets', 'DEFAULT_BRACKETS'],
    ['CSS.COLON', 'Braces and Operators//Colon', 'DEFAULT_SEMICOLON'],
    ['CSS.SEMICOLON', 'Braces and Operators//Semicolon', 'DEFAULT_SEMICOLON'],
    ['CSS.COMMA', 'Braces and Operators//Comma', 'DEFAULT_COMMA'],
    ['CSS.DOT', 'Braces and Operators//Dot', 'DEFAULT_DOT'],
    ['CSS.OPERATORS', 'Braces and Operators//Operator sign', 'DEFAULT_OPERATION_SIGN'],
  ],
  between: [
    ['HTML_TAG_NAME', 'HTML//Tag name', 'DEFAULT_KEYWORD'],
    ['HTML_ATTRIBUTE_NAME', 'HTML//Attribute name', 'DEFAULT_ATTRIBUTE'],
    ['HTML_ATTRIBUTE_VALUE', 'HTML//Attribute value', 'DEFAULT_STRING'],
  ],
  grammar: {
    start: {
      rules: [
        COMMENT,
        STRING,
        KEYWORD,
        /* a declaration ends at a semicolon or with its block; what comes to a { before that is a selector */
        {
          match: /(?<![\w-])([\w-]+)(\s*:)(?=[^;{}]*(?:[;}]|$(?![\s\S])))/,
          as: ['CSS.PROPERTY_NAME', 'CSS.COLON'],
          to: 'value',
        },
        { match: /(\.)(-?[A-Za-z_][\w-]*)/, as: ['CSS.DOT', 'CSS.IDENT'] },
        { match: /#-?[\w-]+/, as: 'CSS.HASH' },
        { match: /::?[\w-]+/, as: 'CSS.PSEUDO' },
        NUMBER,
        { match: /-?[A-Za-z_][\w-]*/, as: 'CSS.TAG_NAME' },
        { match: /[{}]/, as: 'CSS.BRACES' },
        { match: /;/, as: 'CSS.SEMICOLON' },
        { match: /:/, as: 'CSS.COLON' },
        ...SIGNS,
      ],
    },
    value: {
      rules: [
        COMMENT,
        STRING,
        { match: /(?=[;}])/, back: true },
        { match: /!\s*important\b/, as: 'CSS.IMPORTANT' },
        { match: /(\burl)(\()([^)"'\s]+)/, as: ['CSS.FUNCTION', 'CSS.PARENTHESES', 'CSS.URL'] },
        { match: /#[\da-fA-F]{3,8}\b/, as: 'CSS.COLOR' },
        { match: /(?<![\w-])-?[A-Za-z_][\w-]*(?=\()/, as: 'CSS.FUNCTION' },
        { match: /-{0,2}[A-Za-z_][\w-]*/, as: 'CSS.PROPERTY_VALUE' },
        NUMBER,
        ...SIGNS,
      ],
    },
  },
  sample: `/* the meters */
@media (min-width: 640px) {
  ul > li.meter:hover, #first[data-kind] {
    color: #3574f0;
    background: url(meter.svg) no-repeat !important;
    margin: calc(2px + 1em);
    content: "kWh";
  }
}`,
});

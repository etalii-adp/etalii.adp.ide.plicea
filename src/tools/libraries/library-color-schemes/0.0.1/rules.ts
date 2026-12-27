/* What the grammars of the languages share: the rules of comments, numbers and signs, and the whole of what JSON and YAML
   are made of, which more languages than one are written in. */
import type { TextGrammar, TextRule } from '../../../../core/platform/client/language';
import type { ColorElement, LanguageColors } from './language';

/** A comment from // to the end of its line. */
export const lineComment = (as: string): TextRule => ({ match: /\/\/.*/, as });
/** A comment between the two signs of one, or up to the end of the text where it is not closed. */
export const blockComment = (as: string): TextRule => ({ match: /\/\*(?:[^*]|\*(?!\/))*(?:\*\/)?/, as });
/** A number of the C family, with what separates its digits and says its type. */
export const number = (as: string): TextRule => ({
  match:
    /\b(?:0[xX][\da-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|\d[\d_]*(?:\.\d[\d_]*)?(?:[eE][+-]?\d+)?)[a-zA-Z]{0,2}\d{0,3}\b/,
  as,
});
/** The signs of the C family, each kind an element of its own. */
export const signs = (as: {
  braces: string;
  brackets: string;
  parentheses: string;
  comma: string;
  dot: string;
  semicolon: string;
  operator: string;
}): readonly TextRule[] => [
  { match: /[{}]/, as: as.braces },
  { match: /[[\]]/, as: as.brackets },
  { match: /[()]/, as: as.parentheses },
  { match: /,/, as: as.comma },
  { match: /\.(?!\.)/, as: as.dot },
  { match: /;/, as: as.semicolon },
  { match: /[-+*/%=<>!&|^~?:.]+/, as: as.operator },
];

/* ---- JSON (JsonSyntaxHighlighterFactory) ------------------------------------------------------------------------- */

const JSON_ELEMENTS: readonly ColorElement[] = [
  ['JSON.PROPERTY_KEY', 'Property key', 'DEFAULT_INSTANCE_FIELD'],
  ['JSON.STRING', 'String//String text', 'DEFAULT_STRING'],
  ['JSON.VALID_ESCAPE', 'String//Valid escape sequence', 'DEFAULT_VALID_STRING_ESCAPE'],
  ['JSON.INVALID_ESCAPE', 'String//Invalid escape sequence', 'DEFAULT_INVALID_STRING_ESCAPE'],
  ['JSON.NUMBER', 'Number', 'DEFAULT_NUMBER'],
  ['JSON.KEYWORD', 'Keyword', 'DEFAULT_KEYWORD'],
  ['JSON.IDENTIFIER', 'Identifier', 'DEFAULT_IDENTIFIER'],
  ['JSON.LINE_COMMENT', 'Comments//Line comment', 'DEFAULT_LINE_COMMENT'],
  ['JSON.BLOCK_COMMENT', 'Comments//Block comment', 'DEFAULT_BLOCK_COMMENT'],
  ['JSON.BRACES', 'Braces and Operators//Braces', 'DEFAULT_BRACES'],
  ['JSON.BRACKETS', 'Braces and Operators//Brackets', 'DEFAULT_BRACKETS'],
  ['JSON.COMMA', 'Braces and Operators//Comma', 'DEFAULT_COMMA'],
  ['JSON.COLON', 'Braces and Operators//Colon', 'DEFAULT_SEMICOLON'],
];
const jsonText = (rest: string): TextGrammar[string] => ({
  rest,
  rules: [
    { match: /\\(?:["\\/bfnrt]|u[\da-fA-F]{4})/, as: 'JSON.VALID_ESCAPE' },
    { match: /\\./, as: 'JSON.INVALID_ESCAPE' },
    { match: /"/, as: rest, back: true },
    { match: /$/, back: true },
  ],
});
const JSON_GRAMMAR: TextGrammar = {
  start: {
    rules: [
      lineComment('JSON.LINE_COMMENT'),
      blockComment('JSON.BLOCK_COMMENT'),
      { match: /"(?=(?:[^"\\\n]|\\.)*"\s*:)/, as: 'JSON.PROPERTY_KEY', to: 'key' },
      { match: /"/, as: 'JSON.STRING', to: 'text' },
      { match: /-?\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b/, as: 'JSON.NUMBER' },
      { match: /[A-Za-z_$][\w$]*/, words: { 'JSON.KEYWORD': 'true|false|null' }, as: 'JSON.IDENTIFIER' },
      { match: /[{}]/, as: 'JSON.BRACES' },
      { match: /[[\]]/, as: 'JSON.BRACKETS' },
      { match: /,/, as: 'JSON.COMMA' },
      { match: /:/, as: 'JSON.COLON' },
    ],
  },
  key: jsonText('JSON.PROPERTY_KEY'),
  text: jsonText('JSON.STRING'),
};
/** The colors of a language that is written as JSON, by the name of its tool. */
export const jsonColors = (name: string, sample: string): LanguageColors => ({
  name,
  elements: JSON_ELEMENTS,
  grammar: JSON_GRAMMAR,
  sample,
});

/* ---- YAML (YAMLHighlighter) -------------------------------------------------------------------------------------- */

const YAML_ELEMENTS: readonly ColorElement[] = [
  ['YAML_SCALAR_KEY', 'Key', 'DEFAULT_KEYWORD'],
  ['YAML_SCALAR_VALUE', 'Scalar value', 'TEXT'],
  ['YAML_SCALAR_STRING', 'String//Single quoted string', 'DEFAULT_STRING'],
  ['YAML_SCALAR_DSTRING', 'String//Double quoted string', 'DEFAULT_STRING'],
  ['YAML_SCALAR_LIST', 'Scalar block', 'TEXT'],
  ['YAML_ANCHOR', 'Anchor and alias', 'DEFAULT_IDENTIFIER'],
  ['YAML_COMMENT', 'Comment', 'DEFAULT_LINE_COMMENT'],
  ['YAML_SIGN', 'Sign', 'DEFAULT_OPERATION_SIGN'],
];
/* the texts in quotes, which can go on over lines */
const YAML_QUOTED: readonly TextRule[] = [
  { match: /"(?:[^"\\]|\\[\s\S])*"?/, as: 'YAML_SCALAR_DSTRING' },
  { match: /'(?:[^']|'')*'?/, as: 'YAML_SCALAR_STRING' },
];
const YAML_COMMENT: TextRule = { match: /(?<!\S)#.*/, as: 'YAML_COMMENT' };
/* a key is at most 1024 characters long, as YAML has it */
const YAML_KEY: readonly TextRule[] = [
  {
    match: /("(?:[^"\\\n]|\\.)*"|(?<!')'(?:[^'\n]|'')*')(\s*:)(?=\s|$)/,
    as: ['YAML_SCALAR_KEY', 'YAML_SIGN'],
  },
  {
    match: /([^\s#"'[\]{},&*!|>%@`:-][^\n:#,[\]{}]{0,1023}|-[^\s:#,[\]{}][^\n:#,[\]{}]{0,1022})(:)(?=\s|$)/,
    as: ['YAML_SCALAR_KEY', 'YAML_SIGN'],
  },
];
/* a text of lines after | or >: the lines after it that are deeper than the one it is on, which its number of spaces
   says; a grammar cannot count, so each depth up to 16 is a rule of its own */
const YAML_BLOCKS: readonly TextRule[] = Array.from({ length: 9 }, (_, at): TextRule => {
  const deeper = at * 2 + 1;
  const less = at ? `{${at * 2 - 1},${at * 2}}` : '{0}';
  return {
    match: new RegExp(
      `([|>](?<=^ ${less}(?:- +)?[^\\s#-][^\\n]*[:-] +(?:[!&]\\S+ +)?[|>])[-+\\d]*)([ \\t]*(?:#[^\\n]*)?)((?:\\n(?: {${deeper},}[^\\n]*|[ \\t]*(?=\\n|$)))+)`,
    ),
    as: ['YAML_SIGN', 'YAML_COMMENT', 'YAML_SCALAR_LIST'],
  };
});
const YAML_GRAMMAR: TextGrammar = {
  start: {
    rules: [
      YAML_COMMENT,
      { match: /^(?:---|\.\.\.)(?=\s|$)/, as: 'YAML_SIGN' },
      ...YAML_BLOCKS,
      ...YAML_KEY,
      ...YAML_QUOTED,
      { match: /(?<!\S)[&*][^\s,[\]{}]+/, as: 'YAML_ANCHOR' },
      { match: /(?<!\S)-(?=\s|$)|[[\]{},]|(?<!\S)[|>][-+\d]*(?=\s|$)/, as: 'YAML_SIGN' },
      { match: /[^\s#"'[\]{},][^\n#,[\]{}]*(?:(?<=\S)#[^\n#,[\]{}]*)*/, as: 'YAML_SCALAR_VALUE' },
    ],
  },
};
/** The colors of a language that is written as YAML, by the name of its tool. */
export const yamlColors = (name: string, sample: string): LanguageColors => ({
  name,
  elements: YAML_ELEMENTS,
  grammar: YAML_GRAMMAR,
  sample,
});

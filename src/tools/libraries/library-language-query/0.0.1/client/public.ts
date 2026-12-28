/* What the query languages share on the pages: how the text of a query is colored, with the color schemes of IntelliJ
   IDEA (library-color-schemes). Its published sources hold no support for these languages, so what an element looks like
   is what every language there falls back to: a keyword as a keyword, a function as a function call. */
import {
  blockComment,
  colorsFor,
  type ColorElement,
  type LanguageLook,
} from '../../../library-color-schemes/0.0.1/client/public';
import type { TextRule } from '../../../../../core/platform/client/language';
import { namesIn } from '../../../../../core/platform/fields';

/* the elements a query language can have, each with its label and what it falls back to, in the order of the settings */
const SHARED = {
  KEYWORD: ['Keyword', 'DEFAULT_KEYWORD'],
  TYPE: ['Type', 'DEFAULT_KEYWORD'],
  FUNCTION: ['Function', 'DEFAULT_FUNCTION_CALL'],
  IDENTIFIER: ['Name', 'DEFAULT_IDENTIFIER'],
  NUMBER: ['Number', 'DEFAULT_NUMBER'],
  STRING: ['String', 'DEFAULT_STRING'],
  LINE_COMMENT: ['Comments//Line comment', 'DEFAULT_LINE_COMMENT'],
  BLOCK_COMMENT: ['Comments//Block comment', 'DEFAULT_BLOCK_COMMENT'],
  PARENTHESES: ['Braces and Operators//Parentheses', 'DEFAULT_PARENTHS'],
  BRACKETS: ['Braces and Operators//Brackets', 'DEFAULT_BRACKETS'],
  BRACES: ['Braces and Operators//Braces', 'DEFAULT_BRACES'],
  COMMA: ['Braces and Operators//Comma', 'DEFAULT_COMMA'],
  DOT: ['Braces and Operators//Dot', 'DEFAULT_DOT'],
  SEMICOLON: ['Braces and Operators//Semicolon', 'DEFAULT_SEMICOLON'],
  OPERATORS: ['Braces and Operators//Operator sign', 'DEFAULT_OPERATION_SIGN'],
} as const satisfies Readonly<Record<string, readonly [label: string, fallback: string]>>;
type Shared = keyof typeof SHARED;

/* the signs that are elements by themselves, where a language has them */
const SIGNS: ReadonlyArray<readonly [Shared, RegExp]> = [
  ['PARENTHESES', /[()]/],
  ['BRACKETS', /[[\]]/],
  ['BRACES', /[{}]/],
  ['COMMA', /,/],
  ['DOT', /\.(?!\.)/],
  ['SEMICOLON', /;/],
  ['OPERATORS', /[-+*/%=<>!&|^~?:.]+/],
];

export interface QueryColors {
  /* what the tool is called (ToolNamed), and what the keys of its elements begin with */
  readonly name: string;
  readonly key: string;
  /* which of the shared elements it has */
  readonly has: readonly Shared[];
  /* the elements it has alone, by the key without what keys begin with */
  readonly own?: readonly ColorElement[];
  /* the comment that ends a line */
  readonly comment: RegExp;
  /* its rules before the shared ones, soonest first, with the elements by the keys without what keys begin with */
  readonly rules: readonly TextRule[];
  readonly keywords: string;
  readonly types?: string;
  /* whether its words are the same in capitals */
  readonly anyCase?: boolean;
  readonly sample: string;
}

/** A rule that matches any of the words, with a bar between them, also in capitals where the language has them so. */
export function wordRule(words: string, as: string, anyCase = false): TextRule {
  const said = anyCase ? words.replace(/[a-z]/g, letter => `[${letter}${letter.toUpperCase()}]`) : words;
  /* a word may hold a dash, as project-away does: what is before the dash is then no word by itself */
  return { match: new RegExp(`(?<![\\w-])(?:${said})(?![\\w-])`), as };
}

/** How the texts of a query language are colored, and the setting that says with which scheme. */
export function queryColors(said: QueryColors): LanguageLook {
  const keyed = (element: string): string => (element ? `${said.key}_${element}` : '');
  const has = (element: Shared): boolean => said.has.includes(element);
  const rules: readonly TextRule[] = [
    ...said.rules,
    { match: said.comment, as: 'LINE_COMMENT' },
    ...(has('BLOCK_COMMENT') ? [blockComment('BLOCK_COMMENT')] : []),
    /* what follows a dot is a name, also where it is written as a keyword */
    { match: /(\.)([A-Za-z_]\w*)(?=\()/, as: ['DOT', 'FUNCTION'] },
    { match: /(\.)([A-Za-z_]\w*)/, as: ['DOT', 'IDENTIFIER'] },
    wordRule(said.keywords, 'KEYWORD', said.anyCase),
    ...(said.types ? [wordRule(said.types, 'TYPE', said.anyCase)] : []),
    { match: /\b[A-Za-z_]\w*(?=\()/, as: 'FUNCTION' },
    { match: /[A-Za-z_]\w*/, as: 'IDENTIFIER' },
    { match: /\d+(?:\.\d+)?(?:[eE][-+]?\d+)?[a-z]*/, as: 'NUMBER' },
    ...SIGNS.filter(([element]) => has(element)).map(([as, match]): TextRule => ({ match, as })),
  ];
  return colorsFor({
    name: said.name,
    elements: [
      ...(said.own ?? []).map(([key, label, fallback]): ColorElement => [keyed(key), label, fallback ?? 'TEXT']),
      ...namesIn(SHARED)
        .filter(has)
        .map((element): ColorElement => [keyed(element), ...SHARED[element]]),
    ],
    grammar: {
      start: {
        rules: rules.map((rule): TextRule => ({
          ...rule,
          ...(rule.as === undefined ? {} : { as: typeof rule.as === 'string' ? keyed(rule.as) : rule.as.map(keyed) }),
        })),
      },
    },
    sample: said.sample,
  });
}

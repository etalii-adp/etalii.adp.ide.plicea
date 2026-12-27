/* The tests a TypeScript or JavaScript file holds for the test runner of Node.js (node:test), read from its text as a
   test explorer lists them before anything runs (as the Test Explorer of Visual Studio Code and WebStorm show a test as
   soon as it is written): each call of test or it with the name it is given, in the describe or suite calls it is
   written in, and what .skip, .todo or { skip } skip. Its full name, the names of its suites and its own joined by " > ",
   is the name its result is read back under (results.ts), so that a result finds its test. Vitest, Jest and Mocha write
   tests in the same words, so their tests are found too. This is a reading of the text, not of the code that runs: a
   test whose name is made while it runs shows once it ran. */
import { nonEmpty, nth } from '../../../../core/platform/present';

/** One test as the source says it. */
export interface SourceTest {
  /* the names of its suites and its own, joined by " > " */
  readonly fullName: string;
  /* the names of the suites it is in, outermost first */
  readonly suites: readonly string[];
  readonly name: string;
  /* why it is skipped, where .skip, .todo or { skip } says it is: the word, or the reason given */
  readonly skip?: string;
  /* where its call is written, from 1 */
  readonly line: number;
}

/** What joins the names of a test's suites and its own in its full name. */
export const JOIN = ' > ';

/** Whether a file is one the test runner of Node.js runs by its name: *.test.*, *-test.*, *_test.* or test.*, of
    JavaScript or TypeScript (https://nodejs.org/api/test.html#running-tests-from-the-command-line). */
export const isTestFile = (name: string): boolean =>
  /(?:^|[.\-_])test\.(?:[cm]?js|[cm]?ts)$/.test(name) || /^test\.(?:[cm]?js|[cm]?ts)$/.test(name);

/* a comment, or a template or a text that is no name of a test, blanked to spaces of its length so that places stay;
   the texts themselves are kept, where the names are */
function blanked(text: string): string {
  return text.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, found => found.replace(/[^\n]/g, ' '));
}
const lineAt = (text: string, offset: number): number => text.slice(0, offset).split('\n').length;

/* where the call that opens at an offset (its parenthesis) is closed, past the texts written in it; the end of the text
   where it is not */
function closeOf(code: string, open: number): number {
  let depth = 0;
  let next = open;
  while (next < code.length) {
    const at = next++;
    const char = code[at];
    if (char === '"' || char === "'" || char === '`') {
      while (next < code.length && code[next] !== char) {
        next += code[next] === '\\' ? 2 : 1;
      }
      next++;
    } else if (char === '(') {
      depth++;
    } else if (char === ')' && --depth === 0) {
      return at;
    }
  }
  return code.length;
}

const CALL =
  /(?<![\w.$])(describe|suite|test|it)(?:\.(skip|todo|only))?\s*\(\s*(?:(["'])((?:\\.|(?!\3)[^\\\n])*)\3|`((?:\\.|[^`\\$])*)`)/g;

/** The tests of a file, in the order they are written. */
export function testsInSource(text: string): SourceTest[] {
  const code = blanked(text);
  interface Suite {
    readonly name: string;
    readonly start: number;
    readonly end: number;
    readonly skip?: string;
  }
  const suites: Suite[] = [];
  const found: SourceTest[] = [];
  for (let match = CALL.exec(code); match; match = CALL.exec(code)) {
    const [whole, word = '', modifier, , quoted, templated] = match;
    const name = (quoted ?? templated ?? '').replace(/\\(.)/g, '$1');
    const open = code.indexOf('(', match.index + word.length);
    const end = closeOf(code, open);
    /* { skip: true } or { skip: 'why' }, { todo } after the name */
    const options = /^\s*,\s*\{([^}]*)\}/.exec(code.slice(match.index + whole.length));
    const optioned = options && /\b(skip|todo)\s*:\s*(?:(["'])((?:\\.|(?!\2).)*)\2|true)/.exec(nth(options, 1));
    const own =
      modifier === 'skip' || modifier === 'todo'
        ? modifier
        : optioned
          ? (nonEmpty(optioned[3]) ?? optioned[1])
          : undefined;
    const around = suites.filter(suite => suite.start < match.index && match.index < suite.end);
    const skip = own ?? around.find(suite => suite.skip)?.skip;
    if (word === 'describe' || word === 'suite') {
      suites.push({ name, start: open, end, ...(skip ? { skip } : {}) });
      continue;
    }
    const names = around.map(suite => suite.name);
    found.push({
      fullName: [...names, name].join(JOIN),
      suites: names,
      name,
      ...(skip ? { skip } : {}),
      line: lineAt(code, match.index),
    });
  }
  return found;
}

/** The pattern the test runner of Node.js runs one test by: its full name with spaces between the names, as
    --test-name-pattern matches a test with the names of its suites before its own. */
export const namePatternOf = (fullName: string): string =>
  `^${fullName
    .split(JOIN)
    .join(' ')
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`;

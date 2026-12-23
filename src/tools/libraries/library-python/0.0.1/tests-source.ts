/* The tests a Python file holds, read from its text as a test explorer lists them before anything runs: the functions
   and methods pytest collects (https://docs.pytest.org/en/stable/explanation/goodpractices.html), each function whose
   name starts with test, in a module or in a class whose name starts with Test, and those of the classes of unittest.
   This is a reading of the text, not of the code that runs: the cases of a test that is run once for each of
   its values (parametrize), and a test a plugin or another class brings, show once they ran. */

/** One test as the source says it. */
export interface SourceTest {
  /* its path in the file as pytest names it: the classes it is in and its function, joined by :: */
  readonly name: string;
  /* why it is left out, where a decorator says it is: the reason given, or that word */
  readonly skip?: string;
  /* where its function is written, from 1 */
  readonly line: number;
}

/** Whether pytest looks for tests in a file, by its name. */
export const isTestFile = (name: string): boolean => /^(?:test_.*|.*_test)\.py$/.test(name);

/* where a text that starts at an offset ends, with its prefix read already */
function pastText(text: string, at: number): number {
  const quote = text.charAt(at);
  const triple = quote.repeat(3);
  const long = text.startsWith(triple, at);
  let next = at + (long ? 3 : 1);
  while (next < text.length) {
    if (text[next] === '\\') {
      next += 2;
    } else if (long ? text.startsWith(triple, next) : text[next] === quote || text[next] === '\n') {
      return next + (long ? 3 : 1);
    } else {
      next++;
    }
  }
  return text.length;
}
/* the text with its comments and its texts blanked to spaces of their length, so that places and lines stay */
function blanked(text: string): string {
  let code = '';
  for (let at = 0; at < text.length;) {
    const next = text.charAt(at);
    let past = at;
    if (next === '#') {
      const end = text.indexOf('\n', at);
      past = end < 0 ? text.length : end;
    } else if (next === '"' || next === "'") {
      past = Math.min(pastText(text, at), text.length);
    }
    if (past > at) {
      code += text.slice(at, past).replace(/[^\n]/g, ' ');
      at = past;
    } else {
      code += next;
      at++;
    }
  }
  return code;
}

/** A statement of a file: where it starts and ends, and its code. */
interface Statement {
  readonly start: number;
  readonly end: number;
  readonly code: string;
}
/* the statements that start a line, each with the lines its open brackets and its backslashes take in */
function statementsOf(code: string): Statement[] {
  const found: Statement[] = [];
  let start = 0;
  let depth = 0;
  for (let at = 0; at <= code.length; at++) {
    const next = code[at];
    if (next === '(' || next === '[' || next === '{') {
      depth++;
    } else if (next === ')' || next === ']' || next === '}') {
      depth = Math.max(0, depth - 1);
    } else if ((next === '\n' && !depth && code[at - 1] !== '\\') || at === code.length) {
      const line = code.slice(start, at);
      if (line.trim()) {
        found.push({ start, end: at, code: line });
      }
      start = at + 1;
    }
  }
  return found;
}

const DEFINED =
  /^([ \t]*)(?:(class)|(?:async[ \t]+)?def)[ \t]+([\p{XID_Start}_][\p{XID_Continue}]*)\s*(?:\(([\s\S]*?)\)\s*:)?/u;
const SKIPPED = /^\s*@\s*(?:\w+\.)*skip\b/;
const REASON = /(?:reason\s*=\s*|\(\s*)(?:"((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)')/;

/** The tests of a file, in the order they are written. */
export function testsInSource(text: string): SourceTest[] {
  const code = blanked(text);
  const found: SourceTest[] = [];
  /* the classes and functions a statement is in: how far each is indented, and its name where it is a class of tests */
  const open: Array<{ readonly indent: number; readonly name: string | null; readonly skip?: string }> = [];
  let decorators: Statement[] = [];
  for (const one of statementsOf(code)) {
    const indent = /^[ \t]*/.exec(one.code)?.[0].length ?? 0;
    while ((open.at(-1)?.indent ?? -1) >= indent) {
      open.pop();
    }
    if (/^\s*@/.test(one.code)) {
      decorators.push(one);
      continue;
    }
    const defined = DEFINED.exec(one.code);
    const skipped = decorators.find(decorator => SKIPPED.test(decorator.code));
    decorators = [];
    if (!defined) {
      continue;
    }
    const [, , isClass, name = '', bases = ''] = defined;
    const reason = skipped ? REASON.exec(text.slice(skipped.start, skipped.end)) : null;
    const skip = skipped ? (reason?.[1] ?? reason?.[2] ?? 'skipped') : undefined;
    if (isClass) {
      const ofTests = name.startsWith('Test') || /TestCase\b/.test(bases);
      open.push({ indent, name: ofTests ? name : null, ...(skip === undefined ? {} : { skip }) });
      continue;
    }
    if (name.startsWith('test') && open.every(level => level.name !== null)) {
      const left = skip ?? open.find(level => level.skip !== undefined)?.skip;
      found.push({
        name: [...open.map(level => level.name), name].join('::'),
        ...(left === undefined ? {} : { skip: left }),
        line: code.slice(0, one.start).split('\n').length,
      });
    }
    /* what is written in a function is no test */
    open.push({ indent, name: null });
  }
  return found;
}

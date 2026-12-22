/* The tests a Rust file holds, read from its text as a test explorer lists them before anything runs (as RustRover and
   rust-analyzer show a test as soon as it is written): each function with a test attribute (#[test], #[tokio::test] and
   the like), in the modules it is written in, and what #[ignore] leaves out. This is a reading of the text, not of
   the code that is built: a test a macro makes, as #[rstest] makes one of each case, and a test in the documentation
   show once they ran. */

/** One test as the source says it. */
export interface SourceTest {
  /* its path in the file: the modules it is written in and its function, joined by :: as cargo names it */
  readonly name: string;
  /* why it is left out, where #[ignore] says it is: the reason given, or that word */
  readonly skip?: string;
  /* where its function is written, from 1 */
  readonly line: number;
}

/* what holds no code: comments, which nest, texts, raw ones among them, and characters, which a lifetime is not */
const RAW = /^(?:br|cr|r)(#*)"/;
const CHARACTER = /^b?'(?:\\(?:x[0-9A-Fa-f]{2}|u\{[0-9A-Fa-f_]+\}|[^xu])|[^'\\\n])'/u;
/* where a comment, a text or a character that starts at an offset ends; the offset itself where none starts there */
function pastText(text: string, at: number): number {
  if (text.startsWith('//', at)) {
    const end = text.indexOf('\n', at);
    return end < 0 ? text.length : end;
  }
  if (text.startsWith('/*', at)) {
    let depth = 1;
    let next = at + 2;
    while (next < text.length && depth) {
      const opens = text.startsWith('/*', next);
      const closes = text.startsWith('*/', next);
      depth += opens ? 1 : closes ? -1 : 0;
      next += opens || closes ? 2 : 1;
    }
    return next;
  }
  const near = text.slice(at, at + 40);
  const inWord = at > 0 && /\w/.test(text.charAt(at - 1));
  const raw = inWord ? null : RAW.exec(near);
  if (raw) {
    const close = `"${raw[1] ?? ''}`;
    const end = text.indexOf(close, at + raw[0].length);
    return end < 0 ? text.length : end + close.length;
  }
  if (text[at] === '"') {
    let next = at + 1;
    while (next < text.length && text[next] !== '"') {
      next += text[next] === '\\' ? 2 : 1;
    }
    return next + 1;
  }
  return at + (CHARACTER.exec(near)?.[0].length ?? 0);
}
/* the text with those blanked to spaces of their length, so that places and lines stay */
function blanked(text: string): string {
  let code = '';
  for (let at = 0; at < text.length;) {
    const past = Math.min(pastText(text, at), text.length);
    if (past > at) {
      code += text.slice(at, past).replace(/[^\n]/g, ' ');
      at = past;
    } else {
      code += text.charAt(at++);
    }
  }
  return code;
}

/* where the bracket that opens at an offset is closed */
function closeOf(code: string, open: number): number {
  let depth = 0;
  for (let at = open; at < code.length; at++) {
    if (code[at] === '[') {
      depth++;
    } else if (code[at] === ']' && --depth === 0) {
      return at;
    }
  }
  return code.length;
}

/* an attribute that makes a function a test: test itself, or one of a crate that ends in it, as tokio::test */
const TEST = /^\s*(?:(?:\w+\s*::\s*)*test|rstest)\s*(?:\(|$)/;
const IGNORE = /^\s*ignore\b(?:\s*=\s*"((?:\\.|[^"\\])*)")?/;
const NEXT = /#!?\s*\[|\bmod\s+(?:r#)?(\w+)\s*\{|\bfn\s+(?:r#)?(\w+)|[{};]/g;

/** The tests of a file, in the order they are written. */
export function testsInSource(text: string): SourceTest[] {
  const code = blanked(text);
  const found: SourceTest[] = [];
  /* what each brace that is open now opened: a module by its name, or something else */
  const open: Array<string | null> = [];
  let attributes: string[] = [];
  NEXT.lastIndex = 0;
  for (let match = NEXT.exec(code); match; match = NEXT.exec(code)) {
    const [word, module, named] = match;
    if (word.startsWith('#')) {
      const start = match.index + word.length;
      const end = closeOf(code, start - 1);
      attributes.push(text.slice(start, end));
      NEXT.lastIndex = end + 1;
      continue;
    }
    if (named) {
      if (attributes.some(one => TEST.test(one))) {
        const ignored = attributes.map(one => IGNORE.exec(one)).find(Boolean);
        found.push({
          name: [...open.filter(one => one !== null), named].join('::'),
          ...(ignored ? { skip: ignored[1] ?? 'ignored' } : {}),
          line: code.slice(0, match.index).split('\n').length,
        });
      }
    } else if (word === '}') {
      open.pop();
    } else if (word !== ';') {
      open.push(module ?? null);
    }
    attributes = [];
  }
  return found;
}

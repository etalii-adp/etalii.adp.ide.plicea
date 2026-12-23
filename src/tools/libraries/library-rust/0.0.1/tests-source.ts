/* The tests a Rust file holds, read from its text as a test explorer lists them before anything runs (as RustRover and
   rust-analyzer show a test as soon as it is written): each function with a test attribute (#[test], #[tokio::test] and
   the like), in the modules it is written in, and what #[ignore] leaves out. This is a reading of the text, not of
   the code that is built: a test a macro makes, as #[rstest] makes one of each case, and a test in the documentation
   show once they ran. */
import { blanked } from './source-text';

/** One test as the source says it. */
export interface SourceTest {
  /* its path in the file: the modules it is written in and its function, joined by :: as cargo names it */
  readonly name: string;
  /* why it is left out, where #[ignore] says it is: the reason given, or that word */
  readonly skip?: string;
  /* where its function is written, from 1 */
  readonly line: number;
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

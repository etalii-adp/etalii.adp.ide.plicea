/* The xUnit tests a C# file holds, read from its text as a test explorer lists them before anything is built (as
   Rider's unit test explorer and the C# Dev Kit show a test as soon as it is written): each method marked [Fact] or
   [Theory], with the class and the namespace it is in, the cases of a theory ([InlineData]), and what [Fact(Skip = "...")]
   skips. Its full name, Namespace.Class.Method, is the name the test runner reports its result under, so that a result
   finds its test. This is a reading of the text, not of the compiled code: a test made by a base class or a source
   generator shows only once it ran. */
import { present } from '../../../../core/platform/present';

/** One test as the source says it. */
export interface SourceTest {
  /* Namespace.Class.Method */
  readonly fullName: string;
  readonly namespace: string;
  readonly className: string;
  readonly method: string;
  readonly kind: 'fact' | 'theory';
  /* the [InlineData] of a theory, as written */
  readonly cases: readonly string[];
  /* why it is skipped, where [Fact(Skip = "...")] says it is */
  readonly skip?: string;
  /* where its method is written, from 1 */
  readonly line: number;
}

/* a comment, a string or a character, which is no code to read, replaced by spaces of its length so that places stay */
function blanked(text: string): string {
  return text.replace(
    /\/\/[^\n]*|\/\*[\s\S]*?\*\/|@"(?:[^"]|"")*"|\$?"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)'/g,
    found =>
      found.startsWith('"') || found.startsWith('$"') || found.startsWith('@"')
        ? '"' + ' '.repeat(Math.max(0, found.length - 2)) + '"'
        : found.replace(/[^\n]/g, ' '),
  );
}
const lineAt = (text: string, offset: number): number => text.slice(0, offset).split('\n').length;

/* the name of the method a text starts with, after its attributes: the word before its ( and after its modifiers and type; and
   where that ( ends */
function methodIn(text: string): { name: string; end: number } | undefined {
  const attribute = /\s*\[[^\]]*\]/y;
  let at = 0;
  while (attribute.test(text)) {
    at = attribute.lastIndex;
  }
  const head = /^([\w<>[\],.?\s]+)\(/.exec(text.slice(at))?.[1] ?? '';
  const name = /[\w<>[\],.?]\s+(\w+)$/.exec(head.trimEnd())?.[1];
  return name ? { name, end: at + head.length + 1 } : undefined;
}

/** The xUnit tests of a C# file, in the order they are written. */
export function testsInSource(text: string): SourceTest[] {
  const code = blanked(text);
  const found: SourceTest[] = [];
  /* the namespaces and classes the file opens, by where their bodies start and end */
  interface Scope {
    readonly name: string;
    readonly kind: 'namespace' | 'class';
    readonly start: number;
    end: number;
  }
  const scopes: Scope[] = [];
  const fileScoped = /\bnamespace\s+([\w.]+)\s*;/.exec(code);
  /* what stands before each {, back to the { or ; before it, and what it says is opened */
  for (const head of code.matchAll(/(?<![^;{])[^;{]*\{/g)) {
    const match = /\b(namespace|class|record|struct)\s+([\w.]+)/.exec(head[0]);
    if (!match) {
      continue;
    }
    const start = head.index + head[0].length - 1;
    let depth = 0;
    let end = code.length;
    for (let at = start; at < code.length; at++) {
      if (code[at] === '{') {
        depth++;
      } else if (code[at] === '}' && --depth === 0) {
        end = at;
        break;
      }
    }
    scopes.push({
      name: present(match[2], 'match[2]'),
      kind: match[1] === 'namespace' ? 'namespace' : 'class',
      start,
      end,
    });
  }
  const attribute = /\[\s*(?:Xunit\.)?(Fact|Theory)\b([^\]]*)\]/g;
  for (let match = attribute.exec(code); match; match = attribute.exec(code)) {
    /* the method the attribute is on: the next name followed by ( after the attributes and its modifiers */
    const after = code.slice(match.index + match[0].length);
    const method = methodIn(after);
    if (!method) {
      continue;
    }
    const at = match.index;
    const around = scopes.filter(scope => scope.start < at && at < scope.end);
    const classes = around.filter(scope => scope.kind === 'class').map(scope => scope.name);
    if (!classes.length) {
      continue;
    }
    const namespaces = around.filter(scope => scope.kind === 'namespace').map(scope => scope.name);
    const namespace = [...(fileScoped ? [present(fileScoped[1], 'fileScoped[1]')] : []), ...namespaces].join('.');
    /* a nested class is Outer+Inner to the runner */
    const className = classes.join('+');
    const kind = match[1] === 'Theory' ? 'theory' : 'fact';
    const skip = /Skip\s*=\s*"([^"]*)"/.exec(text.slice(match.index, match.index + match[0].length))?.[1];
    const cases: string[] = [];
    const attributes = after.slice(0, method.end);
    const inline = /\[\s*InlineData\s*\(([^)]*)\)\s*\]/g;
    const written = text.slice(match.index + match[0].length, match.index + match[0].length + attributes.length);
    for (let one = inline.exec(written); one; one = inline.exec(written)) {
      cases.push(present(one[1], 'one[1]').trim());
    }
    const { name } = method;
    found.push({
      fullName: [namespace, className, name].filter(Boolean).join('.'),
      namespace,
      className,
      method: name,
      kind,
      cases,
      ...(skip !== undefined ? { skip } : {}),
      line: lineAt(code, match.index + match[0].length + method.end - name.length - 1),
    });
  }
  return found;
}

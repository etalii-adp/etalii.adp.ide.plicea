/* Changes of a YAML text as splices: a value set, taken away, added to a list or moved, each by its path, with every
   other character of the file left as it was. A workflow file is full of comments its authors wrote, which reading and
   writing it as data would lose or move, so nothing here writes a file anew. After each change the text is read again
   and held against what it should then say: where the two differ, as where a value is written through an anchor another
   place uses, or where comments would be lost, the change is refused (Refused) and nothing was changed. */
import {
  type Document,
  type Node,
  type Pair,
  type YAMLMap,
  isAlias,
  isCollection,
  isMap,
  isScalar,
  isSeq,
  parseDocument,
  stringify,
  visit,
} from 'yaml';
import { nth } from '../../../../../../core/platform/present';

// oxlint-disable-next-line plicea/no-null-alias -- null is one of the values a file writes
export type Plain = string | number | boolean | null | Plain[] | { [key: string]: Plain };
export type PlainMap = Record<string, Plain>;
export type Path = ReadonlyArray<string | number>;

/* why a change was not made, in words for the person or the agent who asked for it */
export class Refused extends Error {}

/* ---- reading ------------------------------------------------------------------------------------------------- */

export const parsed = (text: string): Document.Parsed => parseDocument(text, { schema: 'core', version: '1.2' });

export const isPlainMap = (value: unknown): value is PlainMap =>
  !!value && typeof value === 'object' && !Array.isArray(value);

export const keyText = (pair: Pair): string => (isScalar(pair.key) ? String(pair.key.value) : '');
export const pairOf = (map: YAMLMap, key: string | number): Pair | undefined =>
  map.items.find(pair => keyText(pair) === String(key));

/* the node at a path, or undefined where nothing is there; what an alias stands for is written elsewhere */
export function nodeAt(document: Document, path: Path): Node | null | undefined {
  let node = document.contents as Node | null | undefined;
  for (const step of path) {
    if (isAlias(node)) {
      throw new Refused(
        'This part is written through a YAML alias (*), so change it where its anchor (&) is, as text.',
      );
    }
    if (isMap(node)) {
      node = pairOf(node, step)?.value as Node | null | undefined;
    } else if (isSeq(node)) {
      node = node.items[Number(step)] as Node | undefined;
    } else {
      return undefined;
    }
  }
  return node;
}

export const lineStart = (text: string, at: number): number => text.lastIndexOf('\n', at - 1) + 1;
/* the end of the line a place is on, before its line break */
export const lineEnd = (text: string, at: number): number => {
  const end = text.indexOf('\n', at);
  return end < 0 ? text.length : text[end - 1] === '\r' && end - 1 >= at ? end - 1 : end;
};
export const nextLine = (text: string, at: number): number => {
  const end = text.indexOf('\n', at);
  return end < 0 ? text.length : end + 1;
};
export const columnOf = (text: string, at: number): number => at - lineStart(text, at);

export const startOf = (node: Node | null | undefined): number => node?.range?.[0] ?? -1;
/* where what a pair or a node says ends, before any comment or empty line after it */
export function endOfPair(text: string, pair: Pair): number {
  const key = pair.key as Node;
  const after = text.indexOf(':', key.range?.[1] ?? 0) + 1;
  const value = pair.value as Node | null;
  return !value || (isScalar(value) && value.range?.[0] === value.range?.[1])
    ? after
    : Math.max(after, endOf(text, value));
}
/* Where a node of the file ends. */
export function endOf(text: string, node: Node): number {
  if (isCollection(node) && !node.flow && node.items.length) {
    const last = node.items.at(-1);
    return isMap(node) ? endOfPair(text, last as Pair) : endOf(text, last as Node);
  }
  let end = node.range?.[1] ?? 0;
  while (end > startOf(node) && /\s/.test(nth(text, end - 1))) {
    end--;
  }
  return end;
}

/* the start of the comment lines right above a line, which are about what is on it */
export function commentsAbove(text: string, start: number): number {
  let from = start;
  while (from > 0) {
    const before = lineStart(text, from - 1);
    if (!/^[ \t]*#/.test(text.slice(before, from))) {
      break;
    }
    from = before;
  }
  return from;
}
export const holdsComments = (node: Node | null | undefined): boolean => {
  let found = false;
  if (node) {
    visit(node, (_, one) => {
      const said = one as { comment?: string | null; commentBefore?: string | null } | null;
      found ||= !!said && ((!!said.comment && one !== node) || !!said.commentBefore);
    });
  }
  return found;
};

/* ---- writing ------------------------------------------------------------------------------------------------- */

const inFlow = (value: Plain): string =>
  stringify(value, {
    collectionStyle: 'flow',
    lineWidth: 0,
    flowCollectionPadding: true,
    singleQuote: true,
    version: '1.2',
    schema: 'core',
  }).trimEnd();
/* a value on the line of its key, where an expression as ${{ secrets.TOKEN }} needs no quotes */
export const onLine = (value: Plain): string =>
  typeof value === 'object' || (typeof value === 'string' && value.includes('\n'))
    ? flow(value)
    : stringify(value, { lineWidth: 0, singleQuote: true, version: '1.2', schema: 'core' }).trimEnd();
/* [a, b] as people write a list, and { a: b } a map */
export const flow = (value: Plain): string =>
  Array.isArray(value) ? `[${value.map(one => flowEntry(one)).join(', ')}]` : inFlow(value);
const flowEntry = (value: Plain): string => inFlow([value]).slice(1, -1).trim();
export const keyed = (key: string): string => (/^[A-Za-z_][\w./-]*$/.test(key) ? key : inFlow(key));

/* a text that ends a line, without the empty lines at its end */
export function withoutEmptyEnd(text: string): string {
  const kept = text.trimEnd();
  const end = text.indexOf('\n', kept.length);
  return end < 0 ? text : text.slice(0, end + 1);
}

export const pad = (width: number): string => ' '.repeat(width);
/* a text of several lines as a literal block, each line as it is */
function literal(value: string, indent: number): string {
  const body = value.replace(/\r\n/g, '\n');
  const lines = body.replace(/(?<!\n)\n+$/, '').split('\n');
  const chomp = !body.endsWith('\n') ? '-' : body.endsWith('\n\n') ? '+' : '';
  const first = lines.find(line => line.trim()) ?? '';
  const trailing = chomp === '+' ? '\n'.repeat((/(?<!\n)\n+$/.exec(body)?.[0].length ?? 1) - 1) : '';
  return (
    `|${first.startsWith(' ') ? '2' : ''}${chomp}\n` +
    lines.map(line => (line ? pad(indent + 2) + line : '')).join('\n') +
    trailing
  );
}
export const isInline = (value: Plain): boolean =>
  value === null || (typeof value !== 'object' && !(typeof value === 'string' && value.trim().includes('\n')));

/* what follows the colon of a key that stands at a column */
export function afterColon(value: Plain, indent: number): string {
  if (value === null) {
    return '';
  }
  if (typeof value === 'string' && !isInline(value)) {
    return ' ' + literal(value, indent);
  }
  if (Array.isArray(value)) {
    return value.every(isInline) && flow(value).length <= 100
      ? ' ' + flow(value)
      : value.map(one => `\n${pad(indent + 2)}- ${entry(one, indent + 4)}`).join('');
  }
  if (isPlainMap(value)) {
    const members = Object.entries(value);
    return members.length ? `\n${pad(indent + 2)}${membersOf(members, indent + 2)}` : ' {}';
  }
  return ' ' + onLine(value);
}
const membersOf = (members: ReadonlyArray<[string, Plain]>, indent: number): string =>
  members.map(([key, value]) => `${keyed(key)}:${afterColon(value, indent)}`).join(`\n${pad(indent)}`);
/* an entry of a list, whose first character is at a column */
export const entry = (value: Plain, indent: number): string =>
  isPlainMap(value) && Object.keys(value).length
    ? membersOf(Object.entries(value), indent)
    : typeof value === 'string' && !isInline(value)
      ? literal(value, indent - 2)
      : onLine(value);

/* ---- the order keys are written in ---------------------------------------------------------------------------- */

const ROOT = ['name', 'run-name', 'on', 'permissions', 'env', 'defaults', 'concurrency', 'jobs'];
const JOB = [
  'name',
  'if',
  'needs',
  'permissions',
  'runs-on',
  'timeout-minutes',
  'environment',
  'concurrency',
  'outputs',
  'strategy',
  'continue-on-error',
  'container',
  'services',
  'env',
  'defaults',
  'uses',
  'with',
  'secrets',
  'steps',
];
const STEP = [
  'name',
  'id',
  'if',
  'uses',
  'with',
  'timeout-minutes',
  'continue-on-error',
  'shell',
  'working-directory',
  'env',
  'run',
];
export const orderAt = (path: Path): readonly string[] =>
  path.length === 0 ? ROOT : path[0] !== 'jobs' ? [] : path.length === 2 ? JOB : path[2] === 'steps' ? STEP : [];

/* ---- the changes --------------------------------------------------------------------------------------------- */

const canonical = (value: unknown): unknown =>
  Array.isArray(value)
    ? value.map(canonical)
    : isPlainMap(value)
      ? Object.fromEntries(
          Object.entries(value)
            .sort(([one], [other]) => (one < other ? -1 : 1))
            .map(([key, held]) => [key, canonical(held)]),
        )
      : value;
const same = (one: unknown, other: unknown): boolean =>
  JSON.stringify(canonical(one)) === JSON.stringify(canonical(other));

/* the document as data, which a change is held against */
export const dataOf = (text: string): Plain => (parsed(text).toJS() as Plain | undefined) ?? null;

/* a text as it is after a change, where it says what it should; with the line endings the file has */
export function held(before: string, after: string, expected: Plain): string {
  const text = before.includes('\r\n') ? after.replace(/\r?\n/g, '\r\n') : after;
  const document = parsed(text);
  if (document.errors.length || !same(document.toJS(), expected)) {
    throw new Refused(
      'This change cannot be written without changing something else in the file, as where a part is shared through a YAML anchor. Change it as text.',
    );
  }
  return text;
}

/* The data of a workflow with one value changed. */
export function changedData(
  text: string,
  path: Path,
  change: (parent: PlainMap | Plain[], key: string | number) => void,
): Plain {
  /* through JSON, so that what an anchor shares is a value of its own at each place, and a change of one shows */
  const data = (JSON.parse(JSON.stringify(dataOf(text))) as Plain) ?? {};
  let at: Plain = data;
  for (const step of path.slice(0, -1)) {
    at = (at as PlainMap)[step] ?? null;
  }
  const last = path.at(-1);
  if (last === undefined || !at || typeof at !== 'object') {
    throw new Refused('There is nothing there to change.');
  }
  change(at, last);
  return data;
}

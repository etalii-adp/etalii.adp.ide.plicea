/* Changes of a YAML text as splices: a value set, taken away, added to a list or moved, each by its path, with every
   other character of the file left as it was. A workflow file is full of comments its authors wrote, which reading and
   writing it as data would lose or move, so nothing here writes a file anew. After each change the text is read again
   and held against what it should then say: where the two differ, as where a value is written through an anchor another
   place uses, or where comments would be lost, the change is refused (Refused) and nothing was changed. */
import {
  isAlias,
  isCollection,
  isMap,
  isScalar,
  isSeq,
  parseDocument,
  stringify,
  visit,
  type Document,
  type Node,
  type Pair,
  type YAMLMap,
  type YAMLSeq,
} from 'yaml';
import { drop } from '../../../../../../core/platform/drop';

export type Plain = string | number | boolean | null | Plain[] | { [key: string]: Plain };
export type PlainMap = Record<string, Plain>;
export type Path = ReadonlyArray<string | number>;

/* why a change was not made, in words for the person or the agent who asked for it */
export class Refused extends Error {}

/* ---- reading ------------------------------------------------------------------------------------------------- */

export const parsed = (text: string): Document.Parsed => parseDocument(text, { schema: 'core', version: '1.2' });

export const isPlainMap = (value: unknown): value is PlainMap =>
  !!value && typeof value === 'object' && !Array.isArray(value);

const keyText = (pair: Pair): string => (isScalar(pair.key) ? String(pair.key.value) : '');
const pairOf = (map: YAMLMap, key: string | number): Pair | undefined =>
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

const lineStart = (text: string, at: number): number => text.lastIndexOf('\n', at - 1) + 1;
/* the end of the line a place is on, before its line break */
const lineEnd = (text: string, at: number): number => {
  const end = text.indexOf('\n', at);
  return end < 0 ? text.length : text[end - 1] === '\r' && end - 1 >= at ? end - 1 : end;
};
const nextLine = (text: string, at: number): number => {
  const end = text.indexOf('\n', at);
  return end < 0 ? text.length : end + 1;
};
const columnOf = (text: string, at: number): number => at - lineStart(text, at);

const startOf = (node: Node | null | undefined): number => node?.range?.[0] ?? -1;
/* where what a pair or a node says ends, before any comment or empty line after it */
function endOfPair(text: string, pair: Pair): number {
  const key = pair.key as Node;
  const after = text.indexOf(':', key.range?.[1] ?? 0) + 1;
  const value = pair.value as Node | null;
  return !value || (isScalar(value) && value.range?.[0] === value.range?.[1])
    ? after
    : Math.max(after, endOf(text, value));
}
function endOf(text: string, node: Node): number {
  if (isCollection(node) && !node.flow && node.items.length) {
    const last = node.items.at(-1);
    return isMap(node) ? endOfPair(text, last as Pair) : endOf(text, last as Node);
  }
  let end = node.range?.[1] ?? 0;
  while (end > startOf(node) && /\s/.test(text[end - 1])) {
    end--;
  }
  return end;
}

/* the start of the comment lines right above a line, which are about what is on it */
function commentsAbove(text: string, start: number): number {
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
const holdsComments = (node: Node | null | undefined): boolean => {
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
const onLine = (value: Plain): string =>
  typeof value === 'object' || (typeof value === 'string' && value.includes('\n'))
    ? flow(value)
    : stringify(value, { lineWidth: 0, singleQuote: true, version: '1.2', schema: 'core' }).trimEnd();
/* [a, b] as people write a list, and { a: b } a map */
const flow = (value: Plain): string =>
  Array.isArray(value) ? `[${value.map(one => flowEntry(one)).join(', ')}]` : inFlow(value);
const flowEntry = (value: Plain): string => inFlow([value]).slice(1, -1).trim();
const keyed = (key: string): string => (/^[A-Za-z_][\w./-]*$/.test(key) ? key : inFlow(key));

/* a text that ends a line, without the empty lines at its end */
function withoutEmptyEnd(text: string): string {
  const kept = text.trimEnd();
  const end = text.indexOf('\n', kept.length);
  return end < 0 ? text : text.slice(0, end + 1);
}

const pad = (width: number): string => ' '.repeat(width);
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
const isInline = (value: Plain): boolean =>
  value === null || (typeof value !== 'object' && !(typeof value === 'string' && value.trim().includes('\n')));

/* what follows the colon of a key that stands at a column */
function afterColon(value: Plain, indent: number): string {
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
const entry = (value: Plain, indent: number): string =>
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
const orderAt = (path: Path): readonly string[] =>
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
const dataOf = (text: string): Plain => (parsed(text).toJS() as Plain | undefined) ?? null;

/* a text as it is after a change, where it says what it should; with the line endings the file has */
function held(before: string, after: string, expected: Plain): string {
  const text = before.includes('\r\n') ? after.replace(/\r?\n/g, '\r\n') : after;
  const document = parsed(text);
  if (document.errors.length || !same(document.toJS(), expected)) {
    throw new Refused(
      'This change cannot be written without changing something else in the file, as where a part is shared through a YAML anchor. Change it as text.',
    );
  }
  return text;
}

function changedData(
  text: string,
  path: Path,
  change: (parent: PlainMap | Plain[], key: string | number) => void,
): Plain {
  /* through JSON, so that what an anchor shares is a value of its own at each place, and a change of one shows */
  const data = (JSON.parse(JSON.stringify(dataOf(text))) as Plain) ?? {};
  let at: Plain = data;
  for (const step of path.slice(0, -1)) {
    at = (at as PlainMap)[step];
  }
  const last = path.at(-1);
  if (last === undefined || !at || typeof at !== 'object') {
    throw new Refused('There is nothing there to change.');
  }
  change(at, last);
  return data;
}

const splice = (text: string, from: number, to: number, put: string): string =>
  text.slice(0, from) + put + text.slice(to);

/* whether the entries of a collection stand apart, with an empty line between them */
function isSpaced(text: string, starts: readonly number[]): boolean {
  return starts.length > 1 && starts.slice(1).every(start => /\n[ \t]*\r?\n$/.test(text.slice(0, start)));
}
const pairStarts = (text: string, map: YAMLMap): number[] =>
  map.items.map(pair => commentsAbove(text, lineStart(text, startOf(pair.key as Node))));

const COMMENTS = 'This part has comments written among its lines, which the change would lose. Change it as text.';
/* refuses a change that writes over comments */
function keepsComments(node: Node | null | undefined): void {
  if (holdsComments(node)) {
    throw new Refused(COMMENTS);
  }
}

/** The text with a value at a path: written over the one that is there, or added where its key usually stands. What is
    written over may hold comments only where all of it is to go. */
export function setAt(text: string, path: Path, value: Plain, all = false): string {
  const document = parsed(text);
  const above = path.slice(0, -1);
  const key = path[path.length - 1];
  const parent = nodeAt(document, above);
  if (isAlias(parent)) {
    nodeAt(document, path);
  }
  if (!isCollection(parent)) {
    /* on: push has no map yet, nor has a key with nothing after it */
    if (parent && isScalar(parent) && parent.value !== null) {
      throw new Refused('There is a single value where several are needed.');
    }
    if (above.length) {
      return setAt(text, above, { [key]: value });
    }
    const before = text && !text.endsWith('\n') ? text + '\n' : text;
    return held(text, `${before}${keyed(String(key))}:${afterColon(value, 0)}\n`, { [key]: value });
  }
  const expected = changedData(text, path, (at, last) => {
    (at as PlainMap)[last] = value;
  });
  if (parent.flow) {
    let data = expected;
    for (const step of above) {
      data = (data as PlainMap)[step];
    }
    keepsComments(parent);
    /* what grows from nothing is written on lines of its own */
    if (!parent.items.length && above.length) {
      return setAt(text, above, data);
    }
    return held(text, splice(text, startOf(parent), endOf(text, parent), flow(data)), expected);
  }
  if (isSeq(parent)) {
    const item = parent.items[Number(key)] as Node | undefined;
    if (!item) {
      throw new Refused('There is no such entry.');
    }
    keepsComments(item);
    const at = startOf(item);
    return held(text, splice(text, at, endOf(text, item), entry(value, columnOf(text, at))), expected);
  }
  const map = parent as YAMLMap;
  const pair = pairOf(map, key);
  if (pair) {
    const name = pair.key as Node;
    const old = pair.value as Node | null;
    if (isAlias(old)) {
      nodeAt(document, [...path, 0]);
    }
    if (old && 'anchor' in old && old.anchor) {
      throw new Refused('This part has a YAML anchor (&) other parts use. Change it as text.');
    }
    const oneLine = (node: Node | null): boolean =>
      !!node && node.range?.[0] !== node.range?.[1] && !text.slice(startOf(node), endOf(text, node)).includes('\n');
    if (isInline(value) && value !== null && oneLine(old)) {
      return held(text, splice(text, startOf(old), endOf(text, old as Node), onLine(value)), expected);
    }
    if (!all) {
      keepsComments(old);
    }
    const colon = text.indexOf(':', name.range?.[1] ?? 0) + 1;
    const end = endOfPair(text, pair);
    if (isScalar(old) && old.comment) {
      throw new Refused(COMMENTS);
    }
    return held(text, splice(text, colon, end, afterColon(value, columnOf(text, startOf(name)))), expected);
  }
  const first = map.items[0].key as Node;
  const column = columnOf(text, startOf(first));
  const order = orderAt(above);
  const rankOf = (name: string): number => (order.includes(name) ? order.indexOf(name) : order.length);
  const rank = rankOf(String(key));
  const before = [...map.items].reverse().find(one => rankOf(keyText(one)) <= rank);
  const spaced = isSpaced(text, pairStarts(text, map)) || (above.length === 1 && above[0] === 'jobs');
  const written = `${keyed(String(key))}:${afterColon(value, column)}`;
  if (!before) {
    return held(
      text,
      splice(text, startOf(first), startOf(first), `${written}\n${spaced ? '\n' : ''}${pad(column)}`),
      expected,
    );
  }
  const at = lineEnd(text, endOfPair(text, before));
  return held(text, splice(text, at, at, `\n${spaced ? '\n' : ''}${pad(column)}${written}`), expected);
}

/** The text without what is at a path. A map or list that holds nothing afterwards goes with it, except the jobs and
    the steps, which stay, empty. */
export function removeAt(text: string, path: Path): string {
  const document = parsed(text);
  const above = path.slice(0, -1);
  const key = path[path.length - 1];
  const parent = nodeAt(document, above);
  if (nodeAt(document, path) === undefined || !isCollection(parent)) {
    return text;
  }
  if (parent.items.length === 1 && above.length) {
    const stays = (above.length === 1 && above[0] === 'jobs') || above.at(-1) === 'steps';
    return stays ? setAt(text, above, above.at(-1) === 'steps' ? [] : {}, true) : removeAt(text, above);
  }
  const expected = changedData(text, path, (at, last) => {
    if (Array.isArray(at)) {
      at.splice(Number(last), 1);
    } else {
      drop(at, String(last));
    }
  });
  if (parent.flow) {
    let data = expected;
    for (const step of above) {
      data = (data as PlainMap)[step];
    }
    keepsComments(parent);
    return held(text, splice(text, startOf(parent), endOf(text, parent), flow(data)), expected);
  }
  if (isSeq(parent)) {
    const [from, to] = linesOfEntry(text, parent, Number(key));
    return held(text, splice(text, from, to, ''), expected);
  }
  const map = parent as YAMLMap;
  const at = map.items.findIndex(pair => keyText(pair) === String(key));
  const pair = map.items[at];
  const start = startOf(pair.key as Node);
  const line = lineStart(text, start);
  if (text.slice(line, start).trim()) {
    /* the first key of an entry of a list, on the line of its dash: the next key takes its place */
    const next = startOf(map.items[at + 1].key as Node);
    const end = nextLine(text, endOfPair(text, pair));
    const between = text.slice(end, next);
    return held(text, splice(text, start, between.trim() ? end - 1 : next, ''), expected);
  }
  const last = at === map.items.length - 1;
  const from = commentsAbove(text, line);
  let to = nextLine(text, endOfPair(text, pair));
  if (isSpaced(text, pairStarts(text, map))) {
    /* the empty lines between it and the next go with it, or before it where it is the last */
    if (last) {
      return held(text, withoutEmptyEnd(text.slice(0, from)) + text.slice(to), expected);
    }
    while (/^[ \t]*\r?\n/.test(text.slice(to))) {
      to = nextLine(text, to);
    }
  }
  return held(text, splice(text, from, to, ''), expected);
}

/* the lines of an entry of a list, from the comments above it to the line after it */
function linesOfEntry(text: string, list: YAMLSeq, at: number): [from: number, to: number] {
  const item = list.items[at] as Node;
  const from = commentsAbove(text, lineStart(text, dashOf(text, item)));
  return [from, nextLine(text, endOf(text, item))];
}
/* where the dash of an entry is */
function dashOf(text: string, item: Node): number {
  let at = startOf(item);
  while (at > 0) {
    const line = lineStart(text, at);
    const dash = /^[ \t]*-(?=\s|$)/.exec(text.slice(line, lineEnd(text, line)));
    if (dash) {
      return line + dash[0].length - 1;
    }
    at = line - 1;
  }
  throw new Refused('This list is written in a way that cannot be changed here. Change it as text.');
}

/** The text with an entry added to the list at a path, at a place in it; the list is made where there is none. */
export function insertAt(text: string, path: Path, index: number, value: Plain): string {
  const list = nodeAt(parsed(text), path);
  if (!isSeq(list) || !list.items.length) {
    return setAt(text, path, [value]);
  }
  if (list.flow) {
    const data = [...(list.toJS(parsed(text)) as Plain[])];
    data.splice(index, 0, value);
    return setAt(text, path, data);
  }
  const column = columnOf(text, dashOf(text, list.items[0] as Node));
  return insertLines(text, path, index, `${pad(column)}- ${entry(value, column + 2)}\n`, value);
}

/** The text with the list at a path holding these texts. A list written on lines of its own keeps the lines of the
    entries that stay, with their comments, where those are still in the same order. */
export function setList(text: string, path: Path, values: readonly string[]): string {
  const document = parsed(text);
  const list = nodeAt(document, path);
  if (!isSeq(list) || list.flow) {
    return setAt(text, path, [...values]);
  }
  const old = (list.toJS(document) as Plain[]).map(String);
  const kept = old.filter(one => values.includes(one));
  if (!kept.length || kept.join('\n') !== values.filter(one => old.includes(one)).join('\n')) {
    return setAt(text, path, [...values]);
  }
  let now = text;
  for (let at = old.length - 1; at >= 0; at--) {
    if (!values.includes(old[at])) {
      now = removeAt(now, [...path, at]);
    }
  }
  for (const [at, value] of values.entries()) {
    if (!old.includes(value)) {
      now = insertAt(now, path, at, value);
    }
  }
  return now;
}

/* lines of an entry put into a list that has entries */
function insertLines(text: string, path: Path, index: number, lines: string, value: Plain): string {
  const list = nodeAt(parsed(text), path) as YAMLSeq;
  const place = Math.max(0, Math.min(index, list.items.length));
  const expected = changedData(text, [...path, place], at => {
    (at as Plain[]).splice(place, 0, value);
  });
  const whole = text.endsWith('\n') ? text : text + '\n';
  const starts = list.items.map((_, at) => linesOfEntry(whole, list, at)[0]);
  const spaced = isSpaced(whole, starts);
  if (place < list.items.length) {
    return held(text, splice(whole, starts[place], starts[place], lines + (spaced ? '\n' : '')), expected);
  }
  const end = linesOfEntry(whole, list, place - 1)[1];
  return held(text, splice(whole, end, end, (spaced ? '\n' : '') + lines), expected);
}

/** The text with an entry of one list moved to a place in another, or in the same one, where the place is counted
    without it; its lines go with the comments above them, set in as deep as the entries there. */
export function moveEntry(text: string, from: Path, at: number, to: Path, place: number): string {
  const document = parsed(text);
  const list = nodeAt(document, from);
  if (!isSeq(list) || !list.items[at]) {
    throw new Refused('There is no such entry to move.');
  }
  const item = list.items[at] as Node;
  const value = item.toJS(document) as Plain;
  if (list.flow) {
    return insertAt(removeAt(text, [...from, at]), to, place, value);
  }
  const [start, end] = linesOfEntry(text, list, at);
  const deep = columnOf(text, dashOf(text, item));
  const lines = text.slice(start, end).replace(/\r?\n?$/, '\n');
  const without = removeAt(text, [...from, at]);
  let target = nodeAt(parsed(without), to);
  let made = without;
  const fresh = !isSeq(target) || !target.items.length;
  if (fresh) {
    /* a list without entries gets the entry as data first, so that its lines have a place to go */
    made = setAt(without, to, [value]);
    target = nodeAt(parsed(made), to);
    if (!isSeq(target) || target.flow) {
      return made;
    }
  } else if ((target as YAMLSeq).flow) {
    return insertAt(without, to, place, value);
  }
  const column = columnOf(made, dashOf(made, (target as YAMLSeq).items[0] as Node));
  const shifted = lines
    .split('\n')
    .map(line =>
      !line.trim()
        ? line
        : column >= deep
          ? pad(column - deep) + line
          : line.replace(new RegExp(`^ {0,${deep - column}}`), ''),
    )
    .join('\n');
  if (fresh) {
    const [first, last] = linesOfEntry(made, target as YAMLSeq, 0);
    return held(text, splice(made, first, last, shifted), dataOf(made));
  }
  return insertLines(made, to, place, shifted, value);
}

/** The text with the key at a path called something else, its value and place as they were. */
export function renameKey(text: string, path: Path, name: string): string {
  const map = nodeAt(parsed(text), path.slice(0, -1));
  const key = path[path.length - 1];
  const pair = isMap(map) ? pairOf(map, key) : undefined;
  if (!pair) {
    throw new Refused('There is no such key.');
  }
  const node = pair.key as Node;
  const expected = changedData(text, path, (at, last) => {
    const holder = at as PlainMap;
    const value = holder[last];
    drop(holder, String(last));
    holder[name] = value;
  });
  return held(text, splice(text, startOf(node), endOf(text, node), keyed(name)), expected);
}

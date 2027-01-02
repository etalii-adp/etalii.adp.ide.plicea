/* A document that is lists of things and a few values, as a collaboration shares it (spec 102): a map its components and
   what they need, a graph its nodes and its relations. Each part is an object with an id made of its list and its key,
   so that every page knows a part by the same id without its file holding one, and with an order in its list. A change
   of a part says what the part was before, and the host, where it holds the part otherwise by then, keeps both changes:
   of a thing the values each changed, of a text the stretch each typed. What the parts are, and what document they make,
   the kind says. Nothing here names a kind, reads a disk, draws, or knows a network. */
import type { DocumentPart, PartsKind, SharedForm } from '../../../../ide/ide-collaboration/0.0.1/public';
import type { Lines, Shared } from '../../../../ide/ide-collaboration/0.0.1/public';
import { mergedText } from '../../../../ide/ide-hierarchy/0.0.1/service/public';
import { shortGuidOf } from '../../../../../core/platform/ids';
import { jsonForm } from './json-form';
import { ordersOf } from './order';
import { drop } from '../../../../../core/platform/drop';
import { nth } from '../../../../../core/platform/present';

export interface PartObject extends DocumentPart {
  id: string;
  order: number;
  /* what a participant changed the value from, as a change travels; never held */
  was?: unknown;
}

const KEYS = new Set(['id', 'list', 'key', 'order', 'value', 'was']);
const isPlain = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const same = (one: unknown, other: unknown): boolean => JSON.stringify(one) === JSON.stringify(other);

const idOf = (list: string, key: string): string => shortGuidOf(`part/${list}/${key}`);
const lineOf = (part: PartObject): string =>
  JSON.stringify({
    id: part.id,
    list: part.list,
    key: part.key,
    order: part.order,
    value: part.value,
    ...(part.was === undefined ? {} : { was: part.was }),
  });
function objectOf(line: string): PartObject | undefined {
  let read: unknown;
  try {
    read = JSON.parse(line);
  } catch {
    return undefined;
  }
  if (!isPlain(read) || Object.keys(read).some(key => !KEYS.has(key))) {
    return undefined;
  }
  const { id, list, key, order, value, was } = read;
  if (typeof list !== 'string' || typeof key !== 'string' || id !== idOf(list, key)) {
    return undefined;
  }
  if (typeof order !== 'number' || !Number.isFinite(order) || value === undefined) {
    return undefined;
  }
  return { id, list, key, order, value, ...(was === undefined ? {} : { was }) };
}

/* the parts in the order of their lists, each without what it was changed from */
const settled = (shared: Shared<PartObject>): Shared<PartObject> => ({
  objects: shared.objects
    .map(({ was: _was, ...part }) => part)
    .sort((a, b) => (a.list === b.list ? a.order - b.order || (a.id < b.id ? -1 : 1) : a.list < b.list ? -1 : 1)),
});

/* a value two changed at once, from what it was: the text or the members each changed, and else the one that came last */
export function mergedValue(was: unknown, held: unknown, incoming: unknown): unknown {
  if (same(was, held)) {
    return incoming;
  }
  if (typeof was === 'string' && typeof held === 'string' && typeof incoming === 'string') {
    return mergedText(was, held, incoming);
  }
  if (!isPlain(was) || !isPlain(held) || !isPlain(incoming)) {
    return incoming;
  }
  const merged: Record<string, unknown> = { ...held };
  for (const member of new Set([...Object.keys(was), ...Object.keys(incoming)])) {
    if (same(was[member], incoming[member])) {
      continue;
    }
    if (incoming[member] === undefined) {
      drop(merged, member);
    } else {
      merged[member] = incoming[member];
    }
  }
  return merged;
}

const PART_LINES: Lines<PartObject> = {
  lineOf,
  objectOf,
  settled,
  sent: (part, before) => (before && !same(before.value, part.value) ? { ...part, was: before.value } : part),
  merged: (held, incoming) => {
    const { was, ...part } = incoming;
    return was === undefined ? part : { ...part, value: mergedValue(was, held.value, part.value) };
  },
};

/* the parts with a key each has alone in its list: the second of two with one key is told from the first */
function keyed(parts: readonly DocumentPart[]): DocumentPart[] {
  const taken = new Set<string>();
  return parts.map(part => {
    let key = part.key;
    for (let at = 2; taken.has(idOf(part.list, key)); at++) {
      key = `${part.key}#${at}`;
    }
    taken.add(idOf(part.list, key));
    return { ...part, key };
  });
}

function sharedOf(parts: readonly DocumentPart[], before?: Shared<PartObject>): Shared<PartObject> {
  const was = new Map((before?.objects ?? []).map(part => [part.id, part.order]));
  const lists = new Map<string, DocumentPart[]>();
  for (const part of keyed(parts)) {
    lists.set(part.list, [...(lists.get(part.list) ?? []), part]);
  }
  const objects = [...lists.values()].flatMap(list => {
    const ids = list.map(part => idOf(part.list, part.key));
    const orders = ordersOf(ids, was);
    return list.map((part, at) => ({ id: nth(ids, at), ...part, order: nth(orders, at) }));
  });
  return settled({ objects });
}

/* a document with its members in the order the file has them, so that a change of one leaves the others where they are */
function inOrderOf<D>(doc: D, before: () => unknown): D {
  let was: unknown;
  try {
    was = before();
  } catch {
    return doc;
  }
  if (!isPlain(was) || !isPlain(doc)) {
    return doc;
  }
  const names = [...Object.keys(was).filter(name => name in doc), ...Object.keys(doc)];
  return Object.fromEntries(names.map(name => [name, doc[name]])) as D;
}

/** How a document that is its parts is shared, from what its kind says of it: read from the text of its file and written
    to it, so that it is shared the same where a project opens it in its tool and where it opens it as text. */
export function partsForm<D>(kind: PartsKind<D>): SharedForm {
  const { text } = kind;
  const read = (source: string): unknown => {
    if (!source.trim()) {
      return kind.empty();
    }
    return text ? text.read(source) : (JSON.parse(source) as unknown);
  };
  const write = (doc: D, was?: string): string => (text ? text.write(doc, was) : `${JSON.stringify(doc, null, 2)}\n`);
  const form = jsonForm<D, PartObject>({
    kind: kind.kind,
    fileKind: kind.fileKind,
    called: kind.called,
    lines: PART_LINES,
    isDocument: kind.isDocument,
    empty: kind.empty,
    sharedOf: (doc, before) => sharedOf(kind.partsOf(doc), before),
    docOf: shared => kind.docOf(settled(shared).objects),
    wrong: `The ${kind.called} cannot be read.`,
    text: { read, write, shared: (identity, doc) => text?.shared?.(identity, doc) ?? write(doc) },
  });
  return {
    ...form,
    ofText: true,
    fileText: (doc, was) =>
      write(
        inOrderOf(doc as D, () => read(was)),
        was,
      ),
  };
}

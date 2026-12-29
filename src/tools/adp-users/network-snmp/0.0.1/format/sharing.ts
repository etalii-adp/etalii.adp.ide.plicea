/* How a document of SNMP devices is shared by a collaboration (spec 102): each device, watched value, setting, kept
   reading and object of a MIB file an object of its own, known by its id, and the version of the form one more, so that
   two people who work on two settings change two objects. Each keeps its place in its list by a number (collaborate's
   order). No password is in the document, so none is shared. Nothing here draws. */
import type { Lines, Shared, Sharing, SharingKit } from '../../../../ide/ide-collaboration/0.0.1/public';
import { newShortGuid } from '../../../../../core/platform/ids';
import type { TextForm } from '../../../../../core/platform/disk';
import {
  emptyDocument,
  isSnmpDocument,
  type Device,
  type MibObject,
  type Recorded,
  type Setting,
  type SnmpDocument,
  type Watch,
} from '../document';
import { readsSnmp } from './findings';

type Of<T extends string, D> = { id: string; t: T; order: number } & Omit<D, 'id'>;
/* the letter each list is shared under */
export type SnmpObject =
  | Of<'n', Device>
  | Of<'w', Watch>
  | Of<'s', Setting>
  | Of<'r', Recorded>
  | Of<'o', MibObject>
  | { id: string; t: 'd'; order: number; snmp: number };
type SnmpShared = Shared<SnmpObject>;
type List = Exclude<SnmpObject['t'], 'd'>;
interface Listed {
  readonly id?: string;
}
const DOCUMENT = 'd.snmp';
const ID = /^\S{1,60}$/;
const MOST_LINE = 1_000_000;
const KEYS: Readonly<Record<SnmpObject['t'], ReadonlySet<string>>> = {
  n: new Set([
    'name',
    'description',
    'host',
    'port',
    'version',
    'community',
    'writeCommunity',
    'user',
    'auth',
    'privacy',
    'context',
    'writes',
    'timeout',
  ]),
  w: new Set(['device', 'oid', 'name', 'as', 'least', 'most', 'unit']),
  s: new Set(['device', 'oid', 'type', 'value', 'note']),
  r: new Set(['device', 'when', 'values']),
  o: new Set(['name', 'oid', 'module', 'is', 'access', 'values', 'index', 'unit', 'about']),
  d: new Set(['snmp']),
};
const EVERY = new Set(['id', 't', 'order']);

/* what an object says besides its kind and its place, with its id as the document has it */
const plain = (one: SnmpObject): Record<string, unknown> => {
  const { id, t: _, order: __, ...held } = one;
  return { id: id.slice(2), ...held };
};
/** The document that what is shared makes. */
export function docOf(shared: SnmpShared): SnmpDocument {
  const listed = <D>(t: SnmpObject['t']): D[] =>
    shared.objects
      .filter(one => one.t === t)
      .sort((a, b) => a.order - b.order)
      .map(one => plain(one) as D);
  const watches = listed<Watch>('w');
  const settings = listed<Setting>('s');
  const recorded = listed<Recorded>('r');
  const objects = listed<MibObject>('o');
  return {
    snmp: listed<{ snmp: number }>('d')[0]?.snmp ?? 1,
    devices: listed<Device>('n'),
    ...(watches.length ? { watches } : {}),
    ...(settings.length ? { settings } : {}),
    ...(recorded.length ? { recorded } : {}),
    ...(objects.length ? { objects } : {}),
  };
}
const listsOf = (doc: SnmpDocument): ReadonlyArray<readonly [List, readonly Listed[]]> => [
  ['n', doc.devices],
  ['w', doc.watches ?? []],
  ['s', doc.settings ?? []],
  ['r', doc.recorded ?? []],
  ['o', doc.objects ?? []],
];
/** Whether something of a document has no id it can be shared by, or one twice. */
export function needsIds(doc: SnmpDocument): boolean {
  const seen = new Set<string>();
  return listsOf(doc)
    .flatMap(([, list]) => list)
    .some(one => {
      const id = one.id ?? '';
      const isBad = !ID.test(id) || seen.has(id);
      seen.add(id);
      return isBad;
    });
}
/** What is shared of a document, with the orders things had before where they still hold. */
export function sharedOf(ordersOf: SharingKit['ordersOf'], doc: SnmpDocument, before?: SnmpShared): SnmpShared {
  const was = new Map((before?.objects ?? []).map(one => [one.id, one.order] as const));
  const taken = new Set<string>();
  return {
    objects: [
      { id: DOCUMENT, t: 'd', order: 0, snmp: doc.snmp ?? 1 },
      ...listsOf(doc).flatMap(([t, list]) => {
        const ids = list.map(one => {
          const id = one.id && ID.test(one.id) && !taken.has(one.id) ? one.id : newShortGuid();
          taken.add(id);
          return `${t}.${id}`;
        });
        const orders = ordersOf(ids, was);
        return list.map((one, at) => {
          const object: object = { ...one, id: ids[at], t, order: orders[at] };
          return object as SnmpObject;
        });
      }),
    ],
  };
}

export const lines: Lines<SnmpObject> = {
  /* its members in one order, so that the same object is the same line */
  lineOf: one => {
    const { id, t, order, ...held } = one;
    const sorted = Object.entries(held)
      .filter(([, value]) => value !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : 1));
    return JSON.stringify({ id, t, order, ...Object.fromEntries(sorted) });
  },
  objectOf: text => {
    let value: unknown;
    try {
      value = text.length > MOST_LINE ? undefined : JSON.parse(text);
    } catch {
      return undefined;
    }
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      return undefined;
    }
    const one = value as SnmpObject;
    const keys = Object.hasOwn(KEYS, String(one.t)) ? KEYS[one.t] : undefined;
    if (
      !keys ||
      Object.keys(one).some(key => !keys.has(key) && !EVERY.has(key)) ||
      typeof one.id !== 'string' ||
      !Number.isFinite(one.order) ||
      (one.t === 'd' ? one.id !== DOCUMENT : !one.id.startsWith(`${one.t}.`) || !ID.test(one.id.slice(2)))
    ) {
      return undefined;
    }
    return readsSnmp(docOf({ objects: [one] })) ? undefined : one;
  },
};
/** How the documents are shared: the service/collaborate of the tool. */
export const sharingOf =
  (text: TextForm<SnmpDocument>): Sharing =>
  kit =>
    kit.jsonForm<SnmpDocument, SnmpObject>({
      kind: 'network-snmp',
      fileKind: 'adp/network-snmp@0.0.1',
      called: 'SNMP devices',
      lines,
      isDocument: isSnmpDocument,
      empty: emptyDocument,
      sharedOf: (doc, before) => sharedOf(kit.ordersOf, doc, before),
      docOf,
      rewrite: needsIds,
      wrong: 'SNMP devices has devices, and what is watched and set of them.',
      text,
    });

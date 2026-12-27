/* How the document of a network client is shared by a collaboration (spec 102), whatever its protocol: each request and
   each variable an object of its own, known by its id, and the version of the form one object more, so that two people
   who work on two requests change two objects. Each keeps its place in its list by a number (collaborate's order). A
   secret is shared as the name it is; nobody's value of it is in the document. Nothing here draws. */
import type { Lines, Shared, Sharing, SharingKit } from '../../../../ide/ide-collaboration/0.0.1/public';
import { newShortGuid } from '../../../../../core/platform/ids';
import type { TextForm } from '../../../../../core/platform/disk';
import { emptyDocument, isNetDocument, type NetDocument, type NetRequest, type Variable } from '../document';
import { readsOf } from './findings';
import type { Protocol } from './protocol';
import { knownAs } from '../../../../../core/platform/fields';
import { nth } from '../../../../../core/platform/present';

export type NetObject =
  | ({ id: string; t: 'r'; order: number } & Omit<NetRequest, 'id'>)
  | ({ id: string; t: 'v'; order: number } & Omit<Variable, 'id'>)
  | { id: string; t: 'd'; order: number; client: number };
type NetShared = Shared<NetObject>;
const DOCUMENT = 'd.client';
const ID = /^\S{1,60}$/;
const MOST_LINE = 1_000_000;

/* what an object says besides its kind and its place, with its id as the document has it */
const plain = (object: NetObject): Record<string, unknown> => {
  const { id, t: _, order: __, ...held } = object;
  return { id: id.slice(2), ...held };
};
/** The document that what is shared makes. */
export function docOf(shared: NetShared): NetDocument {
  const listed = (t: NetObject['t']): Array<Record<string, unknown>> =>
    shared.objects
      .filter(object => object.t === t)
      .sort((a, b) => a.order - b.order)
      .map(plain);
  const variables = knownAs<Variable[]>(listed('v'));
  return {
    client: Number(listed('d')[0]?.client ?? 1),
    ...(variables.length ? { variables } : {}),
    requests: knownAs(listed('r')),
  };
}
/** Whether something of a document has no id it can be shared by, or one twice. */
export function needsIds(doc: NetDocument): boolean {
  const seen = new Set<string>();
  return [...(doc.variables ?? []), ...doc.requests].some(one => {
    const isBad = !ID.test(one.id) || seen.has(one.id);
    seen.add(one.id);
    return isBad;
  });
}
/** What is shared of a document, with the orders things had before where they still hold. */
export function sharedOf(ordersOf: SharingKit['ordersOf'], doc: NetDocument, before?: NetShared): NetShared {
  const was = new Map((before?.objects ?? []).map(object => [object.id, object.order] as const));
  const taken = new Set<string>();
  const placed = (t: 'r' | 'v', list: ReadonlyArray<NetRequest | Variable>): NetObject[] => {
    const ids = list.map(one => {
      const id = ID.test(one.id) && !taken.has(one.id) ? one.id : newShortGuid();
      taken.add(id);
      return `${t}.${id}`;
    });
    const orders = ordersOf(ids, was);
    return list.map((one, at) => ({ ...one, id: nth(ids, at), t, order: nth(orders, at) }));
  };
  return {
    objects: [
      { id: DOCUMENT, t: 'd', order: 0, client: doc.client },
      ...placed('v', doc.variables ?? []),
      ...placed('r', doc.requests),
    ],
  };
}

/** The lines of the objects of a protocol: one that holds what a request of it does not is refused. */
export function linesOf(protocol: Protocol): Lines<NetObject> {
  const reads = readsOf(protocol);
  const known: Readonly<Record<string, ReadonlySet<string>>> = {
    r: new Set(['id', 't', 'order', 'name', 'description', 'checks', ...protocol.fields.map(field => field.key)]),
    v: new Set(['id', 't', 'order', 'name', 'value', 'secret']),
    d: new Set(['id', 't', 'order', 'client']),
  };
  return {
    /* its members in one order, so that the same object is the same line */
    lineOf: object => {
      const { id, t, order, ...held } = object;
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
      const object = value as NetObject;
      const keys = Object.hasOwn(known, String(object.t)) ? known[object.t] : undefined;
      if (
        !keys ||
        Object.keys(object).some(key => !keys.has(key)) ||
        typeof object.id !== 'string' ||
        !Number.isFinite(object.order) ||
        (object.t === 'd'
          ? object.id !== DOCUMENT
          : !object.id.startsWith(`${object.t}.`) || !ID.test(object.id.slice(2)))
      ) {
        return undefined;
      }
      return reads(docOf({ objects: [object] })) ? undefined : object;
    },
  };
}

/** How the documents of a protocol are shared: the service/collaborate of each tool. */
export const sharingOf =
  (protocol: Protocol, text: TextForm<NetDocument>): Sharing =>
  kit =>
    kit.jsonForm<NetDocument, NetObject>({
      kind: protocol.kind,
      fileKind: `${protocol.type}@0.0.1`,
      called: protocol.label,
      lines: linesOf(protocol),
      isDocument: isNetDocument,
      empty: emptyDocument,
      sharedOf: (doc, before) => sharedOf(kit.ordersOf, doc, before),
      docOf,
      rewrite: needsIds,
      wrong: `The ${protocol.label} has requests and the variables they share.`,
      text,
    });

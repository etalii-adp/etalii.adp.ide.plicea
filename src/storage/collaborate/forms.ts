/* The kinds of document a collaboration shares, and how each is shared (spec 102): how a page's document is held as
   objects with ids (patch.ts), how those objects are made into the document again, the text a guest is welcomed with,
   and the text a guest's page reads the document from. A drawing of Scribbles is its objects as its file holds them;
   a mind map is its nodes (mind-map.ts). Nothing here reads a disk, draws, or knows a network. */
import { readScribbles, writeScribbles } from '../disk/scribbles';
import type { DocumentIdentity } from '../disk/identity';
import type { ScribblesDocument } from '../documents';
import { MIND_LINES, needsIds, nodesOf, treeOf, type MindShared, type MindTree } from './mind-map';
import { SCRIBBLES_LINES, type Lines, type Shared } from './patch';

/* what a text a guest is welcomed with reads as: what identifies the document, and its objects */
export type Welcomed = { identity: DocumentIdentity; shared: Shared } | { error: string };

export interface SharedForm {
  /* the kind of item it shares, as the catalogue names it */
  readonly kind: string;
  /* the kind its file names, with its version, as what identifies it is told to a guest */
  readonly fileKind: string;
  /* what the document is called in what a person reads */
  readonly called: string;
  readonly lines: Lines;
  /* a page's document as objects, keeping what the objects were before where it can; null is an empty document */
  sharedOf(doc: unknown, before?: Shared): Shared;
  /* the document a page holds, made of its objects */
  docOf(shared: Shared): unknown;
  /* whether a page's document is to be written once before it is shared, as a mind map whose nodes have no ids */
  rewrite?(doc: unknown): boolean;
  /* the text a guest is welcomed with, and what it reads as */
  welcomeText(identity: DocumentIdentity, shared: Shared): string;
  welcomed(text: string): Welcomed;
  /* the text of the document as a guest's page reads it, and the document a text a guest's page wrote reads as */
  pageText(identity: DocumentIdentity, shared: Shared): string;
  pageDoc(text: string): { doc: unknown } | { error: string };
}

const SCRIBBLES: SharedForm = {
  kind: 'scribbles',
  fileKind: 'adp/knowledge-scribbles@0.0.1',
  called: 'drawing',
  lines: SCRIBBLES_LINES,
  sharedOf: doc => (doc as ScribblesDocument | null) ?? { objects: [] },
  docOf: shared => shared,
  welcomeText: (identity, shared) => writeScribbles(identity, shared as ScribblesDocument),
  welcomed: text => {
    const read = readScribbles(text);
    return 'error' in read ? read : { identity: read.identity, shared: read.drawing };
  },
  pageText: (identity, shared) => writeScribbles(identity, shared as ScribblesDocument),
  pageDoc: text => {
    const read = readScribbles(text);
    return 'error' in read ? read : { doc: read.drawing };
  },
};

const isTree = (value: unknown): value is MindTree =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as MindTree).root === 'object' &&
  (value as MindTree).root !== null &&
  typeof (value as MindTree).root.text === 'string';
const EMPTY_TREE: MindTree = { root: { text: 'Central topic' } };

/* A mind map's file is JSON of its tree, which a guest's page reads as the host's does. A guest is welcomed with its
   nodes, orders and all, so that both hold the same nodes and a node that is moved goes to the same place in both. */
const MIND_MAP: SharedForm = {
  kind: 'mindmap',
  fileKind: 'adp/knowledge-mind-map@0.0.1',
  called: 'mind map',
  lines: MIND_LINES as unknown as Lines,
  sharedOf: (doc, before) => nodesOf(isTree(doc) ? doc : EMPTY_TREE, before as MindShared | undefined),
  docOf: shared => treeOf(shared as MindShared),
  rewrite: doc => !isTree(doc) || needsIds(doc),
  welcomeText: (identity, shared) =>
    JSON.stringify({
      identity: { id: identity.id, name: identity.name, kind: identity.kind },
      nodes: (shared as MindShared).objects.map(MIND_LINES.lineOf),
    }),
  welcomed: text => {
    try {
      const read = JSON.parse(text) as { identity?: Partial<DocumentIdentity>; nodes?: unknown };
      const { id, name, kind } = read.identity ?? {};
      if (typeof id !== 'string' || typeof name !== 'string' || typeof kind !== 'string' || !Array.isArray(read.nodes))
        return { error: 'The mind map cannot be read.' };
      const objects = [];
      for (const line of read.nodes) {
        const node = typeof line === 'string' ? MIND_LINES.objectOf(line) : undefined;
        if (!node) return { error: 'A node of the mind map cannot be read.' };
        objects.push(node);
      }
      return { identity: { header: [], id, name, kind }, shared: MIND_LINES.settled!({ objects }) };
    } catch {
      return { error: 'The mind map cannot be read.' };
    }
  },
  pageText: (_identity, shared) => JSON.stringify(treeOf(shared as MindShared), null, 2) + '\n',
  pageDoc: text => {
    try {
      const doc: unknown = JSON.parse(text);
      return isTree(doc) ? { doc } : { error: 'A mind map has a central topic.' };
    } catch {
      return { error: 'The mind map cannot be read.' };
    }
  },
};

/* the kinds a collaboration shares, by the kind of item */
const FORMS: ReadonlyMap<string, SharedForm> = new Map([SCRIBBLES, MIND_MAP].map(form => [form.kind, form]));
/* how a kind of item is shared, where it is one a collaboration shares */
export const sharedFormOf = (kind: string): SharedForm | undefined => FORMS.get(kind);
export const SHARED_KINDS: readonly string[] = [...FORMS.keys()];
export { SCRIBBLES as SCRIBBLES_FORM, MIND_MAP as MIND_MAP_FORM };

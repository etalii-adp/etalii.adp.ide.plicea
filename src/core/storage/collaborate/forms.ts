/* The kinds of document a collaboration shares, and how each is shared (spec 102): how a page's document is held as
   objects with ids (patch.ts), how those objects are made into the document again, the text a guest is welcomed with,
   and the text a guest's page reads the document from. Each tool that is shared says how in the collaborate/ folder of
   its folder (src/tools/<set>/<tool>/service/collaborate/), and nothing here names one. Nothing here reads a
   disk, draws, or knows a network. */
import type { DocumentIdentity } from '../../disk/identity';
import { once, userShared } from '../../../tools/set';
import type { Lines, Shared } from './patch';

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
  /* The items whose documents a document shows besides its own, by their ids, as the GeoJSON data of the layers of a
     map view: a collaboration of the document shares them with it, as one of a hierarchy shares what is under it. */
  companions?(doc: unknown): readonly string[];
  /* The files of the item's level a document shows besides its own text, of the paths of that level's files, as a
     Spec Kit shows the files of its project. Where a form says them, the document it shares is { text, files }: the
     page's document and the text of each file by its path, null where it is not shared; the host's page reads and
     saves the files (src/core/client/common/collaborate/session.ts). */
  files?(doc: unknown, paths: readonly string[]): readonly string[];
  /* the text a guest is welcomed with, and what it reads as */
  welcomeText(identity: DocumentIdentity, shared: Shared): string;
  welcomed(text: string): Welcomed;
  /* the text of the document as a guest's page reads it, and the document a text a guest's page wrote reads as */
  pageText(identity: DocumentIdentity, shared: Shared): string;
  pageDoc(text: string): { doc: unknown } | { error: string };
}

/* the kinds a collaboration shares, by the kind of item: the forms the tools provide in their collaborate/ folders */
const FORMS = once(
  (): ReadonlyMap<string, SharedForm> => new Map(userShared().collaborate.map(form => [form.kind, form])),
);
/* how a kind of item is shared, where it is one a collaboration shares */
export const sharedFormOf = (kind: string): SharedForm | undefined => FORMS().get(kind);
/* the kinds a collaboration shares */
export const sharedKinds = (): readonly string[] => [...FORMS().keys()];

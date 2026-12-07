/* The kinds of document a collaboration shares, and how each is shared (spec 102): how a page's document is held as
   objects with ids (patch.ts), how those objects are made into the document again, the text a guest is welcomed with,
   and the text a guest's page reads the document from. Each tool that is shared says how in the collaborate/ folder of
   its backend folder (src/backend/tools/<set>/<tool>/collaborate/), and nothing here names one. Nothing here reads a
   disk, draws, or knows a network. */
import type { DocumentIdentity } from '../../backend/disk/identity';
import { SHARED } from '../../backend/tools/adp/tools-collaborate';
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
  /* the text a guest is welcomed with, and what it reads as */
  welcomeText(identity: DocumentIdentity, shared: Shared): string;
  welcomed(text: string): Welcomed;
  /* the text of the document as a guest's page reads it, and the document a text a guest's page wrote reads as */
  pageText(identity: DocumentIdentity, shared: Shared): string;
  pageDoc(text: string): { doc: unknown } | { error: string };
}

/* the kinds a collaboration shares, by the kind of item: the forms the tools provide in their collaborate/ folders */
const FORMS: ReadonlyMap<string, SharedForm> = new Map(SHARED.map(form => [form.kind, form]));
/* how a kind of item is shared, where it is one a collaboration shares */
export const sharedFormOf = (kind: string): SharedForm | undefined => FORMS.get(kind);
export const SHARED_KINDS: readonly string[] = [...FORMS.keys()];

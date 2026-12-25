/* The kinds of document a collaboration shares, and how each is shared (spec 102): how a page's document is held as
   objects with ids (patch.ts), how those objects are made into the document again, the text a guest is welcomed with,
   and the text a guest's page reads the document from. Each tool that is shared says how in the collaborate/ folder of
   its folder (src/tools/<set>/<tool>/service/collaborate/), collaborate gathers them
   (src/tools/base/collaborate/0.0.1/forms.ts), and nothing here names one. Nothing here reads a
   disk, draws, or knows a network. */
import type { DocumentIdentity } from '../../disk/identity';
import type { TextForm } from '../../platform/disk';
import type { Lines, Shared, SharedObject } from './patch';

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
  /* true where the document is the canvas of a level, its cards, arrows and notes; an item of another kind that holds
     items, as a project that wraps its folder, shares its own file and never a canvas */
  readonly canvas?: boolean;
  /* a page's document as objects, keeping what the objects were before where it can; null is an empty document */
  sharedOf: (doc: unknown, before?: Shared) => Shared;
  /* the document a page holds, made of its objects */
  docOf: (shared: Shared) => unknown;
  /* whether a page's document is to be written once before it is shared, as a mind map whose nodes have no ids */
  rewrite?: (doc: unknown) => boolean;
  /* The items whose documents a document shows besides its own, by their ids, as the GeoJSON data of the layers of a
     map view: a collaboration of the document shares them with it, as one of a hierarchy shares what is under it. */
  companions?: (doc: unknown) => readonly string[];
  /* The files of the item's level a document shows besides its own text, of the paths of that level's files, as a
     Spec Kit shows the files of its project. Where a form says them, the document it shares is { text, files }: the
     page's document and the text of each file by its path, null where it is not shared; the host's page reads and
     saves the files (src/tools/base/collaborate/0.0.1/client/session.ts). */
  files?: (doc: unknown, paths: readonly string[]) => readonly string[];
  /* the text a guest is welcomed with, and what it reads as */
  welcomeText: (identity: DocumentIdentity, shared: Shared) => string;
  welcomed: (text: string) => Welcomed;
  /* the text of the document as a guest's page reads it, and the document a text a guest's page wrote reads as */
  pageText: (identity: DocumentIdentity, shared: Shared) => string;
  pageDoc: (text: string) => { doc: unknown } | { error: string };
}

/* how a kind of item is shared, where it is one a collaboration shares: what collaborate hands the storage
   (src/tools/base/collaborate/0.0.1/forms.ts) */
export type FormOf = (kind: string) => SharedForm | undefined;

/* A document of a kind kept as JSON, as a tool describes it to collaborate's jsonForm: how its objects are lines, how
   a document is made objects and back, and what a guest is told where a text is none. */
export interface JsonKind<D, O extends SharedObject> {
  kind: string;
  fileKind: string;
  called: string;
  lines: Lines<O>;
  /* whether a value is a document of the kind, and the document of a page that holds none */
  isDocument: (value: unknown) => value is D;
  empty: () => D;
  sharedOf: (doc: D, before?: Shared<O>) => Shared<O>;
  docOf: (shared: Shared<O>) => D;
  /* whether a document is written once before it is shared, as one whose parts have no ids */
  rewrite?: (doc: D) => boolean;
  /* what a guest's page is told where the text it wrote is no document of the kind */
  wrong: string;
  companions?: (doc: D) => readonly string[];
  /* how the text of the file of a document is read and written, where that is YAML (src/core/disk/yaml-document.ts): JSON
     without it */
  text?: TextForm<D>;
}

/* What collaborate hands a tool that says how its document is shared (src/tools/base/collaborate/0.0.1/service/forms.ts):
   the forms every text and every JSON document is shared with, and the order of a shared list. A tool imports none
   of it, so that it builds and works without collaborate, which then only shares nothing. */
export interface SharingKit {
  textForm: (kind: string, fileKind: string, called: string) => SharedForm;
  jsonForm: <D, O extends SharedObject>(kind: JsonKind<D, O>) => SharedForm;
  /* the canvas of a kind of item that is a folder of others: its cards, arrows and notes */
  canvasForm: (kind: string, fileKind: string, called: string) => SharedForm;
  ordersOf: (ids: readonly string[], was: ReadonlyMap<string, number>) => number[];
}
/* how a tool says its document is shared, in its service/service.ts: the form itself, or made with what collaborate hands */
export type Sharing = SharedForm | ((kit: SharingKit) => SharedForm);

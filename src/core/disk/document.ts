/* A document that is an .adp of its own (project-format.md, section 11): one file `<name>.adp` that holds what
   identifies the document and everything in it. What identifies it is the same for every kind that is kept that way
   (identity.ts); what the rest of the file holds is read and written by the form of the kind the file names, which
   its tool provides (src/tools/<set>/<tool>/disk/). A file that names no kind of these is read in the form the
   tool set names for it (a knowledge table, which is what every such file was before a second kind was kept this
   way), and says what is wrong with it in that form's words. Nothing here reads a disk. */
import { allShared, once, toolsReady } from '../loader/set';
import type { DiskForm, FormRead } from '../platform/disk';
import type { DocumentIdentity } from './identity';
import { toolOf } from '../platform/kind';

export type { DocumentIdentity } from './identity';
/* what such a file holds beside what identifies it: the document of the tool whose form reads it, which only that tool
   reads (its document.ts) */
export type AdpDocument = object;
/* what a file read as: what identifies the document and the document; or why it cannot be read */
export type DocumentRead = FormRead<AdpDocument>;

/* how the files of one kind are read and written, and what a document nothing was written of yet holds: the forms
   the tools provide in their disk/ folders (src/core/platform/disk.ts), by the type of the kind a file names */
type Form = DiskForm<AdpDocument>;
const FORMS = once(
  (): Readonly<Record<string, Form>> => Object.assign({}, ...allShared().map(set => set.forms)) as Record<string, Form>,
);
/* what a file that names no kind of these is read as: the kind the tool set names for it (UNNAMED), which is what
   every such file was before a second kind was kept this way; where no tool reads such a file, it cannot be read */
const NONE: Form = {
  read: () => ({ error: 'The file names no kind that a tool here reads.' }),
  write: () => {
    throw new Error('A document of a kind that no tool here reads cannot be written.');
  },
  empty: () => ({}),
};
const TABLE = (): Form => {
  const unnamed = allShared().find(set => set.unnamed !== undefined)?.unnamed;
  return (unnamed !== undefined && FORMS()[unnamed]) || NONE;
};

/* the kind a file names on a line of its own, before anything of it is read */
const KIND = /^kind:[ \t]*["']?([^\s"'#]+)/m;
const formOf = (kind: string): Form => {
  const type = toolOf(kind);
  return Object.hasOwn(FORMS(), type) ? FORMS()[type] : TABLE();
};

/* Done once the forms of the kinds of these types are here, where a page loads them when a document of a kind is first
   read (etalii.adp spec 116, part I), with the form a file that names no kind is read as; nothing where they are here
   already, as everywhere but such a page. */
export const formsReady = (kinds: readonly string[]): Promise<void> | undefined => toolsReady(kinds.map(toolOf));
/* what a document's file holds, from its text */
export const readDocument = (source: string): DocumentRead => formOf(KIND.exec(source)?.[1] ?? '').read(source);
/* the text of a document's file: what identifies it, and what it holds in the form of its kind */
export const writeDocument = (identity: DocumentIdentity, document: AdpDocument): string =>
  formOf(identity.kind).write(identity, document);
/* what a document of a kind holds before anything was written of it */
export const emptyDocument = (kind: string): AdpDocument => formOf(kind).empty();

/* The text of a document's file with what it names of items that are gone left out, where the form of its kind names
   items (src/core/platform/disk.ts, without); a text that cannot be read, or whose form names none, is as it was. */
export function withoutGone(source: string, held: (id: string) => boolean): string {
  const read = readDocument(source);
  const form = formOf('error' in read ? '' : read.identity.kind);
  if ('error' in read || !form.without) return source;
  return writeDocument(read.identity, form.without(read.document, held));
}

/* The text of a document's file with what identifies it as it is now: its id, name, kind, icon and the colour of its
   icon, where the icon and the colour are given as nothing for a document that has none. A text that cannot be read
   is left as it is. */
export function stampDocument(source: string, now: Omit<DocumentIdentity, 'header'>): string {
  const read = readDocument(source);
  if ('error' in read) return source;
  const identity: DocumentIdentity = { header: read.identity.header, id: now.id, name: now.name, kind: now.kind };
  if (now.icon) identity.icon = now.icon;
  if (now.colour) identity.colour = now.colour;
  return writeDocument(identity, read.document);
}

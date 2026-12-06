/* A document that is an .adp of its own (project-format.md, section 11): one file `<name>.adp` that holds what
   identifies the document and everything in it. What identifies it is the same for every kind that is kept that way
   (identity.ts); what the rest of the file holds is read and written by the form of the kind the file names. A file
   that names no kind of these is read as a knowledge table, which is what every such file was before a second kind
   was kept this way, and says what is wrong with it in that form's words. Nothing here reads a disk. */
import type { KnowledgeTableDocument, ScribblesDocument } from '../documents';
import type { DocumentIdentity } from './identity';
import { readRepository, writeRepository, type RepositoryDocument } from './repository';
import { readScribbles, writeScribbles } from './scribbles';
import { readTable, writeTable } from './table';

export type { DocumentIdentity } from './identity';
/* what such a file holds beside what identifies it */
export type AdpDocument = KnowledgeTableDocument | ScribblesDocument | RepositoryDocument;
/* what a file read as: what identifies the document and the document; or why it cannot be read */
export type DocumentRead = { identity: DocumentIdentity; document: AdpDocument } | { error: string };

/* how the files of one kind are read and written, and what a document nothing was written of yet holds */
interface Form {
  read: (source: string) => DocumentRead;
  write: (identity: DocumentIdentity, document: AdpDocument) => string;
  empty: () => AdpDocument;
}
const TABLE: Form = {
  read: source => {
    const read = readTable(source);
    return 'error' in read ? read : { identity: read.identity, document: read.table };
  },
  write: (identity, document) => writeTable(identity, document as KnowledgeTableDocument),
  empty: () => ({ properties: [], views: [], rows: [] }),
};
const SCRIBBLES: Form = {
  read: source => {
    const read = readScribbles(source);
    return 'error' in read ? read : { identity: read.identity, document: read.drawing };
  },
  write: (identity, document) => writeScribbles(identity, document as ScribblesDocument),
  empty: () => ({ objects: [] }),
};
/* a repository of a data folder (spec 101): where its clone is, and when it was added */
const REPOSITORY: Form = {
  read: source => {
    const read = readRepository(source);
    return 'error' in read ? read : { identity: read.identity, document: read.repository };
  },
  write: (identity, document) => writeRepository(identity, document as RepositoryDocument),
  empty: () => ({ added: '' }),
};
/* the forms, by the type of the kind a file names */
const FORMS: Record<string, Form> = {
  'adp/knowledge-designer': TABLE,
  'adp/knowledge-scribbles': SCRIBBLES,
  'adp/admin-repository': REPOSITORY,
};

/* the kind a file names on a line of its own, before anything of it is read */
const KIND = /^kind:[ \t]*["']?([^\s"'#]+)/m;
const formOf = (kind: string): Form => {
  const type = kind.replace(/@.*$/, '');
  return Object.hasOwn(FORMS, type) ? FORMS[type] : TABLE;
};

/* what a document's file holds, from its text */
export const readDocument = (source: string): DocumentRead => formOf(KIND.exec(source)?.[1] ?? '').read(source);
/* the text of a document's file: what identifies it, and what it holds in the form of its kind */
export const writeDocument = (identity: DocumentIdentity, document: AdpDocument): string =>
  formOf(identity.kind).write(identity, document);
/* what a document of a kind holds before anything was written of it */
export const emptyDocument = (kind: string): AdpDocument => formOf(kind).empty();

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

/* A document that is an .adp of its own (project-format.md, section 11): one file `<name>.adp` that holds what
   identifies the document and everything in it. What identifies it is the same for every kind that is kept that way
   (identity.ts); what the rest of the file holds is read and written by the form of the kind the file names, which
   its tool provides (src/tools/<set>/<tool>/disk/). A file that names no kind of these is read in the form the
   tool set names for it (a knowledge table, which is what every such file was before a second kind was kept this
   way), and says what is wrong with it in that form's words. Nothing here reads a disk. */
import { allShared, once, toolsReady } from './set';
import type { DiskForm, FormRead, TextForm } from '../platform/disk';
import type { DocumentIdentity } from '../platform/adp-file';
import { kindKnown } from './entry-keys';
import { toolOf } from '../platform/kind';
import { present } from '../platform/present';

export type { DocumentIdentity } from '../platform/adp-file';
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
/* a value that stands on a line of its own under a key, as what identifies a document is written (identity.ts): a
   word, or a text between quotes. It is read here without the YAML reader, which the pages that read no project do not
   load, and only as far as naming the document takes. */
function valueOf(source: string, key: string): string | undefined {
  const found = new RegExp(`^${key}:[ \\t]*(.*?)[ \\t]*$`, 'm').exec(source)?.[1];
  if (found === undefined || found === '') {
    return undefined;
  }
  if (found.startsWith('"')) {
    try {
      return String(JSON.parse(found.replace(/"[ \t]+#.*$/, '"')));
    } catch {
      return undefined;
    }
  }
  if (found.startsWith("'")) {
    return /^'((?:[^']|'')*)'/.exec(found)?.[1]?.replaceAll("''", "'");
  }
  return found.replace(/(?<![ \t])[ \t]+#.*/, '');
}
/* What a file that names a kind no tool here reads is read as (Peter, 2026-12-20): what identifies it alone, so that
   it is an item under its own name of a kind nobody knows (level.ts, kindError), and never a file that "cannot be
   read" in the words of another kind's form. What it holds beside that is its tool's, and is neither read nor
   written until that tool is here. */
const UNKNOWN: Form = {
  read: source => {
    const [id, name, kind] = ['id', 'name', 'kind'].map(key => valueOf(source, key));
    if (!id || !name || !kind) {
      return { error: `The file does not say its ${!id ? 'id' : !name ? 'name' : 'kind'}.` };
    }
    const lines = source.split('\n');
    const first = lines.findIndex(line => !line.startsWith('#'));
    const identity: DocumentIdentity = { header: lines.slice(0, Math.max(first, 0)), id, name, kind };
    const [icon, colour] = ['icon', 'colour'].map(key => valueOf(source, key));
    if (icon) {
      identity.icon = icon;
    }
    if (colour) {
      identity.colour = colour;
    }
    return { identity, document: {} };
  },
  write: () => {
    throw new Error('A document of a kind that no tool here reads cannot be written.');
  },
  empty: () => ({}),
};
const formOf = (kind: string): Form => {
  const type = toolOf(kind);
  if (Object.hasOwn(FORMS(), type)) {
    return present(FORMS()[type], 'FORMS()[type]');
  }
  /* a file that names no kind is of the kind the tool set names for such files. One that names a kind no tool here
     knows is read for what identifies it; where the tools did not say which kinds they know, or the form of a kind
     they know is still on its way to a page (formsReady), it is read as before */
  return kind && !kindKnown(kind) ? UNKNOWN : TABLE();
};

/* Done once the forms of the kinds of these types are here, where a page loads them when a document of a kind is first
   read (etalii.adp spec 116, part I), with the form a file that names no kind is read as; nothing where they are here
   already, as everywhere but such a page. */
export const formsReady = (kinds: readonly string[]): Promise<void> | undefined => toolsReady(kinds.map(toolOf));
/* how the text of a file of a kind is read and written where that file is YAML (yaml-document.ts); nothing for a kind
   whose tool reads its file another way, and on a page before the tool's form is there (formsReady) */
export const textFormOf = (kind: string): TextForm<AdpDocument> | undefined => {
  const type = toolOf(kind);
  return Object.hasOwn(FORMS(), type) ? present(FORMS()[type], 'FORMS()[type]').text : undefined;
};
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
  if ('error' in read || !form.without) {
    return source;
  }
  return writeDocument(read.identity, form.without(read.document, held));
}

/* The text of a document's file with what identifies it as it is now: its id, name, kind, icon and the colour of its
   icon, where the icon and the colour are given as nothing for a document that has none. A text that cannot be read
   is left as it is. */
export function stampDocument(source: string, now: Omit<DocumentIdentity, 'header'>): string {
  const read = readDocument(source);
  if ('error' in read || formOf(read.identity.kind) === UNKNOWN) {
    return source;
  }
  const identity: DocumentIdentity = { header: read.identity.header, id: now.id, name: now.name, kind: now.kind };
  if (now.icon) {
    identity.icon = now.icon;
  }
  if (now.colour) {
    identity.colour = now.colour;
  }
  return writeDocument(identity, read.document);
}

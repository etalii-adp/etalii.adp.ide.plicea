/* What a tool provides to the form of a project on disk (project-format.md, section 11), in the disk/ folder of its
   backend folder: how a document that is an .adp of its own is read from its text and written back, and what a
   document nothing was written of yet holds. The storage in the page and the program both use it, so it knows
   neither: nothing here reads a disk. src/service/disk/document.ts finds a tool's form through the gatherers of the
   tool sets (src/service/tools/<set>/tools-disk.ts), by the type of the kind a file names. */
import type { DocumentIdentity } from '../disk/identity';
import type { Settings } from '../disk/settings';

/* what a file read as: what identifies the document and the document; or why it cannot be read */
export type FormRead<D> = { identity: DocumentIdentity; document: D } | { error: string };

export interface DiskForm<D> {
  read(source: string): FormRead<D>;
  write(identity: DocumentIdentity, document: D): string;
  empty(): D;
  /* the document with what it names of items that are gone left out, where it names items of the project (a copy of
     an example holds only some of them); a document that names none is as it was */
  without?(document: D, held: (id: string) => boolean): D;
}

/* What a tool provides whose document is the files of a folder beside the folder's .adp (project-format.md, section
   12), in the disk/ folder of its backend folder: the files the document is written to, their texts written from a
   document, and what the folder's .adp keeps of it. Nothing here reads a file: what reads the files back is the tool's
   FolderReader, gathered apart (src/service/tools/<set>/tools-html.ts) where it reads with a parser that is for Node.
   The storage, the program and the build find a tool's folder form by the type of its kind
   (src/service/disk/folder.ts), and name none of its files themselves. */
export interface FolderForm<D> {
  /* the files of the folder its document is written to, by their names, in the order they are read in */
  readonly files: readonly string[];
  /* the text of each of those files, written from a document and the name of its item */
  write(name: string, document: D): Readonly<Record<string, string>>;
  /* what the folder's .adp keeps of a document, beside what every .adp keeps */
  settings(document: D): Pick<Settings, 'from' | 'components' | 'sections'>;
}
/* what the files of a folder read as: the document; or a file of them that cannot be read and why; or what is wrong
   between the files, with the files it is in by their names (the folder's .adp as SETTINGS_FILE) */
export type FolderRead<D> =
  { document: D } | { unreadable: string; why: string } | { error: string; files: readonly string[] };
export interface FolderReader<D> {
  /* the document of a folder, from the settings of its .adp and the texts of its files by their names */
  read(folder: string, settings: Settings, texts: Readonly<Record<string, string>>): FolderRead<D>;
}

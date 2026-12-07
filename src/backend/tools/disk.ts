/* What a tool provides to the form of a project on disk (project-format.md, section 11), in the disk/ folder of its
   backend folder: how a document that is an .adp of its own is read from its text and written back, and what a
   document nothing was written of yet holds. The storage in the page and the program both use it, so it knows
   neither: nothing here reads a disk. src/backend/disk/document.ts finds a tool's form through the gatherers of the
   tool sets (src/backend/tools/<set>/tools-disk.ts), by the type of the kind a file names. */
import type { DocumentIdentity } from '../disk/identity';

/* what a file read as: what identifies the document and the document; or why it cannot be read */
export type FormRead<D> = { identity: DocumentIdentity; document: D } | { error: string };

export interface DiskForm<D> {
  read(source: string): FormRead<D>;
  write(identity: DocumentIdentity, document: D): string;
  empty(): D;
}

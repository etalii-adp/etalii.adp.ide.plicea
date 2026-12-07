/* The forms on disk of the tools of the administration portal that keep a document as an .adp of its own, by the type
   of their kind: each from the disk/ folder of its tool. src/storage/disk/document.ts reads them. */
import type { DiskForm } from '../disk';
import { form as repository } from './admin-repository/disk/tools-disk';

export const FORMS: Readonly<Record<string, DiskForm<unknown>>> = {
  'adp/admin-repository': repository,
};

/* a repository of a data folder as its file holds it, which the program reads and writes */
export { readRepository, writeRepository, type RepositoryDocument } from './admin-repository/disk/tools-disk';

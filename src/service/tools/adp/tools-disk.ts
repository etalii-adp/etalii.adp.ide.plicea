/* The forms on disk of the tools of this set (src/service/tools/disk.ts), each from the disk/ folder of its tool:
   those that keep a document as an .adp of its own, and those that keep it as the files of a folder, by the type of
   their kind. src/service/disk/document.ts and src/service/disk/folder.ts read them, with those of the other sets.
   Nothing of a tool is handed on here but its form: what reads or writes a tool's document asks the form. */
import type { DiskForm, FolderForm } from '../disk';
import { form as knowledgeTable } from './knowledge-designer/disk/tools-disk';
import { form as scribbles } from './knowledge-scribbles/disk/tools-disk';
import { folder as webPage } from './web-page/disk/tools-disk';

export const FORMS: Readonly<Record<string, DiskForm<unknown>>> = {
  'adp/knowledge-designer': knowledgeTable,
  'adp/knowledge-scribbles': scribbles,
};

/* what a file that names no kind of these is read as: a knowledge table, which is what every such file was before a
   second kind was kept this way */
export const UNNAMED = 'adp/knowledge-designer';

export const FOLDERS: Readonly<Record<string, FolderForm<unknown>>> = {
  'adp/web-page': webPage as FolderForm<unknown>,
};

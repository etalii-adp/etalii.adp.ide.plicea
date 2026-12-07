/* The forms on disk of the tools of this set that keep a document as an .adp of its own, by the type of their kind:
   each from the disk/ folder of its tool. src/service/disk/document.ts reads them, with those of the other sets. */
import type { DiskForm } from '../disk';
import { form as knowledgeTable } from './knowledge-designer/disk/tools-disk';
import { form as scribbles } from './knowledge-scribbles/disk/tools-disk';

export const FORMS: Readonly<Record<string, DiskForm<unknown>>> = {
  'adp/knowledge-designer': knowledgeTable,
  'adp/knowledge-scribbles': scribbles,
};

/* what of a tool's form is read and written beyond its documents, by the storage, the program and the pages: the
   objects of a drawing as the lines its file holds, a knowledge table as its file, and the files of a web page */
export { lineOfObject, objectLines, objectOfLine, objectsOf } from './knowledge-scribbles/disk/tools-disk';
export { readTable, writeTable } from './knowledge-designer/disk/tools-disk';
export { PAGE_CSS, PAGE_HTML, pageOf, sectionLinesOf, writePageHtml } from './web-page/disk/tools-disk';

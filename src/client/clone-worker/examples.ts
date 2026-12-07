/* The examples as the worker of the showcase has them (etalii.adp spec 105, T029, FR-013): in the place of the modules
   the build writes of examples/ (src/service/backends/_example/gen/examples/), which the worker does not carry, each
   folder is read from the clone's own examples/ when it is asked for, so the New Project wizard offers and copies what
   the clone holds. build.mjs puts this module where src/service/backends/_example/load.ts imports those modules. The
   web pages among the files are read into the documents their tool is handed, as example.mjs reads them for those
   modules. */
import { readdir, readFile } from 'node:fs/promises';
import type { ExampleFiles } from '../../service/backends/_example/bundle';
import { FOLDER_FACTS } from '../../service/backends/_example/gen/examples/folders';
import type { PageDocument } from '../../storage/documents';
import { pageOf, PAGE_CSS, PAGE_HTML } from '../../service/tools/adp/tools-disk';
import { readPageHtml } from '../../service/tools/adp/tools-html';
import { readSettings } from '../../service/disk/settings';

const WEB_PAGE = /^adp\/web-page(@|$)/;
/* the web pages among the files, each as the document its tool is handed, by the id of the page; a page that cannot be
   read is left out, and opens as the program opens any page it cannot read */
function pagesOf(texts: Record<string, string>): Record<string, PageDocument> {
  const pages: Record<string, PageDocument> = {};
  for (const [path, text] of Object.entries(texts)) {
    if (!path.endsWith('/.adp')) continue;
    const folder = path.slice(0, -'/.adp'.length);
    const read = readSettings(text);
    if ('error' in read || !WEB_PAGE.test(read.settings.kind ?? '')) continue;
    const html = readPageHtml(texts[`${folder}/${PAGE_HTML}`] ?? '');
    if ('error' in html) continue;
    const page = pageOf(folder, read.settings, html.sections, texts[`${folder}/${PAGE_CSS}`] ?? '');
    if (!('error' in page)) pages[read.settings.id] = page.page;
  }
  return pages;
}

/* the folder of the clone, where its examples/ is */
let clone = '/plicea';
export function examplesOf(dir: string): void {
  clone = dir.replace(/\/+$/, '');
}

/* the text of every file of a folder of the examples, by its path from the folder of the examples */
async function filesOf(folder: string): Promise<ExampleFiles> {
  const examples = `${clone}/examples`;
  const files: Record<string, string> = {};
  for (const entry of await readdir(`${examples}/${folder}`, { recursive: true, withFileTypes: true }))
    if (entry.isFile()) {
      const path = `${entry.parentPath}/${entry.name}`;
      files[path.slice(examples.length + 1)] = String(await readFile(path, 'utf8')).replace(/\r\n/g, '\n');
    }
  return { files, pages: pagesOf(files) };
}

export const FOLDERS: Record<string, { load: () => Promise<ExampleFiles>; leads: string[]; project: boolean }> =
  Object.fromEntries(
    Object.entries(FOLDER_FACTS).map(([folder, facts]) => [folder, { ...facts, load: () => filesOf(folder) }]),
  );

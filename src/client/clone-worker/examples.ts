/* The examples as the worker of the showcase has them (etalii.adp spec 105, T029, FR-013): in the place of the modules
   the build writes of examples/ (src/service/backends/_example/gen/examples/), which the worker does not carry, each
   folder is read from the clone's own examples/ when it is asked for, so the New Project wizard offers and copies what
   the clone holds. build.mjs puts this module where src/service/backends/_example/load.ts imports those modules. The
   web pages among the files are read into the documents their tool is handed, as example.mjs reads them for those
   modules. */
import { readdir, readFile } from 'node:fs/promises';
import type { ExampleFiles } from '../../service/backends/_example/bundle';
import { FOLDER_FACTS } from '../../service/backends/_example/gen/examples/folders';
import { folderReaderOf } from '../../service/tools/readers';
import { readSettings } from '../../service/disk/settings';
import { pictureType } from '../../storage';

/* the elements among the files whose documents are the files of their folders (a web page), each as the document its
   tool is handed, by the id of the element; one that cannot be read is left out, and opens as the program opens any
   such element it cannot read */
function pagesOf(texts: Record<string, string>): ExampleFiles['pages'] {
  const pages: ExampleFiles['pages'] = {};
  for (const [path, text] of Object.entries(texts)) {
    if (!path.endsWith('/.adp')) continue;
    const folder = path.slice(0, -'/.adp'.length);
    const read = readSettings(text);
    if ('error' in read) continue;
    const reader = folderReaderOf(read.settings.kind ?? '');
    if (!reader) continue;
    const files = Object.fromEntries(
      Object.entries(texts)
        .filter(([name]) => name.startsWith(folder + '/') && !name.slice(folder.length + 1).includes('/'))
        .map(([name, file]) => [name.slice(folder.length + 1), file]),
    );
    const page = reader.read(folder, read.settings, files);
    if ('document' in page) pages[read.settings.id] = page.document as ExampleFiles['pages'][string];
  }
  return pages;
}

/* the folder of the clone, where its examples/ is */
let clone = '/plicea';
export function examplesOf(dir: string): void {
  clone = dir.replace(/\/+$/, '');
}

/* the text of every file of a folder of the examples, and its pictures in base64 (spec 107), by its path from the
   folder of the examples */
async function filesOf(folder: string): Promise<ExampleFiles> {
  const examples = `${clone}/examples`;
  const files: Record<string, string> = {};
  const pictures: Record<string, string> = {};
  for (const entry of await readdir(`${examples}/${folder}`, { recursive: true, withFileTypes: true }))
    if (entry.isFile()) {
      const path = `${entry.parentPath}/${entry.name}`;
      const read = await readFile(path);
      const bytes = typeof read === 'string' ? new TextEncoder().encode(read) : read;
      if (pictureType(bytes)) pictures[path.slice(examples.length + 1)] = base64Of(bytes);
      else files[path.slice(examples.length + 1)] = new TextDecoder().decode(bytes).replace(/\r\n/g, '\n');
    }
  return { files, pictures, pages: pagesOf(files) };
}
/* bytes as base64 */
function base64Of(bytes: Uint8Array): string {
  let text = '';
  for (let at = 0; at < bytes.length; at += 0x8000) text += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  return btoa(text);
}

export const FOLDERS: Record<string, { load: () => Promise<ExampleFiles>; leads: string[]; project: boolean }> =
  Object.fromEntries(
    Object.entries(FOLDER_FACTS).map(([folder, facts]) => [folder, { ...facts, load: () => filesOf(folder) }]),
  );

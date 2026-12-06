/* Reads the examples (examples/, each a project as its files) and the YAML files of what the showcase draws around a
   project, and writes them as one module, which the seed (src/storage/backends/_example/index.ts) imports and the type
   check holds against the shapes in shape.ts: node example.mjs. It writes nothing into examples/.

   A web page of the examples is its .adp, its page.html and its page.css (project-format.md, section 12). HTML is read
   with a parser that is for Node, so the pages are read here, into the document the page tool is handed, and no page
   of the concept reads HTML. */
import { build } from 'esbuild';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parse } from 'yaml';
import { ownFiles } from './own-files.mjs';

const dir = 'src/storage/backends/_example/';
const examples = 'examples';
/* the folder of the examples that is a data folder, as the administration portal of the showcase starts with it */
const ADMINISTRATION = 'administration';

/* every YAML file of a folder, by its name without the ending */
async function folderData(folder) {
  const data = {};
  for (const file of (await readdir(folder)).filter(f => f.endsWith('.yaml')).sort()) {
    try {
      data[file.replace(/\.yaml$/, '')] = parse(await readFile(folder + file, 'utf8'), {
        prettyErrors: true,
        strict: true,
        uniqueKeys: true,
      });
    } catch (e) {
      throw new Error(`${folder}${file}: ${e.message}`);
    }
  }
  return data;
}
/* the text of each of those files; a line end is LF whatever the clone's system made of it */
async function filesUnder(folder) {
  const texts = {};
  for (const path of await ownFiles(folder))
    texts[path] = (await readFile(join(folder, path), 'utf8')).replace(/\r\n/g, '\n');
  return texts;
}
/* The modules that read a web page from its three files, built as one module this script can import: they are
   TypeScript, as everything that reads the form of a project on disk. The module is written beside the packages it
   imports, under a name of this process alone, and taken away once it is imported. */
let reading;
const pageModules = () =>
  (reading ??= (async () => {
    const outfile = join('node_modules', '.cache', 'adp-hosted', `page-modules-${process.pid}.mjs`);
    await build({
      stdin: {
        contents: `export { readPageHtml } from './src/storage/disk/page-html';
export { pageOf, PAGE_CSS, PAGE_HTML } from './src/storage/disk/page';
export { readSettings } from './src/storage/disk/settings';`,
        resolveDir: '.',
        loader: 'ts',
      },
      outfile,
      bundle: true,
      packages: 'external',
      format: 'esm',
      platform: 'node',
      target: 'node22',
      logLevel: 'warning',
    });
    try {
      return await import(pathToFileURL(outfile).href);
    } finally {
      await rm(outfile, { force: true });
    }
  })());

const WEB_PAGE = /^adp\/web-page(@|$)/;
/* The web pages among the files of the examples, each as the document its tool is handed, by the id of the page. A
   page that cannot be read stops the build with what is wrong. */
export async function pagesOf(texts) {
  const { readPageHtml, pageOf, readSettings, PAGE_CSS, PAGE_HTML } = await pageModules();
  const pages = {};
  for (const [path, text] of Object.entries(texts)) {
    if (!path.endsWith('/.adp')) continue;
    const folder = path.slice(0, -'/.adp'.length);
    const read = readSettings(text);
    if ('error' in read || !WEB_PAGE.test(read.settings.kind)) continue;
    const wrong = why => new Error(`${examples}/${folder}: ${why}`);
    for (const file of [PAGE_HTML, PAGE_CSS])
      if (!(texts[`${folder}/${file}`] ?? '').trim()) throw wrong(`a web page without what its ${file} holds`);
    const html = readPageHtml(texts[`${folder}/${PAGE_HTML}`]);
    if ('error' in html) throw wrong(`${PAGE_HTML} cannot be read. ${html.error}`);
    const page = pageOf(folder, read.settings, html.sections, texts[`${folder}/${PAGE_CSS}`]);
    if ('error' in page) throw wrong(page.error);
    pages[read.settings.id] = page.page;
  }
  return pages;
}

/* The example data: every YAML file of its folder, by its name without the ending, under the name of each folder in it
   (but the one the build writes) the files of that folder, under examples the text of every file of the examples but those of the data folder, which are
   under administration, and under examplePages the web pages among them as their documents. */
export async function exampleData() {
  const data = await folderData(dir);
  for (const entry of (await readdir(dir, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name)))
    if (entry.isDirectory() && entry.name !== 'gen') data[entry.name] = await folderData(dir + entry.name + '/');
  /* the example data folder of the administration portal is no project of the user portal: its files are their own
     (spec 101, FR-050) */
  const all = await filesUnder(examples);
  const inFolder = path => path.startsWith(ADMINISTRATION + '/');
  data.examples = Object.fromEntries(Object.entries(all).filter(([path]) => !inFolder(path)));
  data.administration = Object.fromEntries(
    Object.entries(all)
      .filter(([path]) => inFolder(path))
      .map(([path, text]) => [path.slice(ADMINISTRATION.length + 1), text]),
  );
  data.examplePages = await pagesOf(data.examples);
  return data;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const data = await exampleData();
  await mkdir(dir + 'gen', { recursive: true });
  await writeFile(
    dir + 'gen/data.ts',
    `/* Written by example.mjs from the YAML files of this folder. Change those, not this. */\nimport type { Data } from '../shape';\n\nexport const data: Data = ${JSON.stringify(data, null, 1)};\n`,
  );
}

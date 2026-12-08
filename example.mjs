/* Reads the examples (examples/, each a project as its files) and the YAML files of what the showcase draws around a
   project, and writes them as one module, which the seed (src/service/backends/_example/index.ts) imports and the type
   check holds against the shapes in shape.ts: node example.mjs. It writes nothing into examples/.

   A web page of the examples is its .adp, its page.html and its page.css (project-format.md, section 12). HTML is read
   with a parser that is for Node, so the pages are read here, into the document the page tool is handed, and no page
   of the concept reads HTML. */
import { build } from 'esbuild';
import * as fs from 'node:fs';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parse } from 'yaml';
import { ownFiles } from './own-files.mjs';

const dir = 'src/service/backends/_example/';
/* the folders of the tools, by their set; what is no tool in a set's folder is the gatherers of each side */
const TOOLS = 'src/tools/';
const SIDES = new Set(['client', 'service']);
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
/* whether a file begins as a PNG, JPEG, GIF or WebP picture does (src/storage/pictures.ts says the same) */
const isPicture = bytes =>
  [
    [0x89, 0x50, 0x4e, 0x47],
    [0xff, 0xd8, 0xff],
    [0x47, 0x49, 0x46, 0x38],
  ].some(first => first.every((byte, at) => bytes[at] === byte)) ||
  (bytes.subarray(0, 4).toString('latin1') === 'RIFF' && bytes.subarray(8, 12).toString('latin1') === 'WEBP');
/* the text of each of those files, a line end LF whatever the clone's system made of it, and the files that are
   pictures in base64 (spec 107), apart */
async function filesUnder(folder) {
  const texts = {};
  const pictures = {};
  for (const path of await ownFiles(folder)) {
    const bytes = await readFile(join(folder, path));
    if (isPicture(bytes)) pictures[path] = bytes.toString('base64');
    else texts[path] = bytes.toString('utf8').replace(/\r\n/g, '\n');
  }
  return { texts, pictures };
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
        contents: `export { folderReaderOf } from './src/tools/readers';
export { folderFormOf } from './src/service/disk/folder';
export { readSettings } from './src/service/disk/settings';`,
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

/* The example archive (etalii.adp spec 109, src/service/examples-archive.ts): the examples as a git repository with
   its remote beside it, as examples/history.yaml says their history, in one file a worker writes into its file
   system. It is made in a folder of its own on this computer, which is taken away again; names, addresses and times
   are the history's, so the same files give the same bytes. */
export async function examplesArchive() {
  const outfile = join('node_modules', '.cache', 'adp-hosted', `examples-archive-${process.pid}.mjs`);
  await build({
    stdin: {
      contents: `export { pack } from './src/service/examples-archive';
export { makeExamples, readHistory, REPOSITORY, REMOTES } from './src/service/examples-history';`,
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
  const made = await mkdtemp(join(tmpdir(), 'plicea-examples-'));
  try {
    const { pack, makeExamples, readHistory, REPOSITORY, REMOTES } = await import(pathToFileURL(outfile).href);
    const history = readHistory(
      await readFile(join(examples, 'history.yaml'), 'utf8'),
      JSON.parse(await readFile(join(examples, 'history.schema.json'), 'utf8')),
    );
    const files = new Map();
    for (const path of await ownFiles(examples)) files.set(path, new Uint8Array(await readFile(join(examples, path))));
    const at = made.replaceAll('\\', '/');
    await makeExamples(fs, history, files, at);
    return await pack(fs, [REPOSITORY, REMOTES], at);
  } finally {
    await rm(outfile, { force: true });
    await rm(made, { recursive: true, force: true });
  }
}

/* The elements among the files of the examples whose documents are the files of their folders (a web page), each as
   the document its tool is handed, by the id of the element. One that cannot be read stops the build with what is
   wrong. */
export async function pagesOf(texts) {
  const { folderReaderOf, folderFormOf, readSettings } = await pageModules();
  const pages = {};
  for (const [path, text] of Object.entries(texts)) {
    if (!path.endsWith('/.adp')) continue;
    const folder = path.slice(0, -'/.adp'.length);
    const read = readSettings(text);
    if ('error' in read) continue;
    const form = folderFormOf(read.settings.kind ?? '');
    const reader = folderReaderOf(read.settings.kind ?? '');
    if (!form || !reader) continue;
    const wrong = why => new Error(`${examples}/${folder}: ${why}`);
    const files = {};
    for (const file of form.files) {
      files[file] = texts[`${folder}/${file}`] ?? '';
      if (!files[file].trim()) throw wrong(`a ${read.settings.kind} without what its ${file} holds`);
    }
    const page = reader.read(folder, read.settings, files);
    if ('unreadable' in page) throw wrong(`${page.unreadable} cannot be read. ${page.why}`);
    if ('error' in page) throw wrong(page.error);
    pages[read.settings.id] = page.document;
  }
  return pages;
}

/* The example data: every YAML file of its folder, by its name without the ending, under the name of each folder in it
   (but the one the build writes) the files of that folder, under examples the text of every file of the examples but
   those of the data folder, which the build writes as a module per folder of them, and under administration those of
   the data folder, and under tools what the service/example/tools-example.yaml of each tool says, by the type of its kind. */
export async function exampleData() {
  const data = await folderData(dir);
  /* the hosting services are the product's, offered by the wizard of every backend: a module of their own */
  delete data.hosting;
  for (const entry of (await readdir(dir, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name)))
    if (entry.isDirectory() && entry.name !== 'gen') data[entry.name] = await folderData(dir + entry.name + '/');
  /* what each tool says of an item of its kind that no file of the examples holds (its service/example/tools-example.yaml),
     by the type of the kind: the tool's service/example/tools-example.ts is handed it */
  data.tools = {};
  for (const set of (await readdir(TOOLS, { withFileTypes: true })).filter(
    one => one.isDirectory() && !SIDES.has(one.name),
  ))
    for (const tool of (await readdir(TOOLS + set.name, { withFileTypes: true })).filter(
      one => one.isDirectory() && !SIDES.has(one.name),
    )) {
      const said = await folderData(`${TOOLS}${set.name}/${tool.name}/service/example/`).catch(e => {
        if (e.code === 'ENOENT') return {};
        throw e;
      });
      if (said['tools-example'] !== undefined) data.tools[`${set.name}/${tool.name}`] = said['tools-example'];
    }
  /* the example data folder of the administration portal is no project of the user portal: its files are their own
     (spec 101, FR-050) */
  const { texts: all, pictures } = await filesUnder(examples);
  const inFolder = path => path.startsWith(ADMINISTRATION + '/');
  data.pictures = pictures;
  data.examples = Object.fromEntries(Object.entries(all).filter(([path]) => !inFolder(path)));
  data.administration = Object.fromEntries(
    Object.entries(all)
      .filter(([path]) => inFolder(path))
      .map(([path, text]) => [path.slice(ADMINISTRATION.length + 1), text]),
  );
  return data;
}

/* The folders of the examples that become a bundle of their own, which the storage loads when it needs them: every
   folder of examples/ but the data folder. A folder that holds a project (its root .adp) is an example the wizard can
   make a copy of; the others hold what the links of an example lead into, and are loaded with it. */
export function bundlesOf(examples) {
  const folders = [...new Set(Object.keys(examples).map(path => path.split('/')[0]))]
    .filter(folder => Object.keys(examples).some(path => path.startsWith(folder + '/')))
    .sort();
  const bundles = {};
  for (const folder of folders) {
    const files = Object.fromEntries(Object.entries(examples).filter(([path]) => path.startsWith(folder + '/')));
    /* the folders of the examples that the links of this one lead into: what a link names after the folder the
       examples are in, through the links of those as well */
    const leads = new Set();
    for (const text of Object.values(files))
      for (const [, root] of text.matchAll(/^ {2}root: (?:examples\/)([^/\s]+)/gm))
        if (root !== folder) leads.add(root);
    bundles[folder] = { files, leads: [...leads].sort(), project: `${folder}/.adp` in files };
  }
  return bundles;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { examples, pictures, ...data } = await exampleData();
  await mkdir(dir + 'gen', { recursive: true });
  await writeFile(
    dir + 'gen/data.ts',
    `/* Written by example.mjs from the YAML files of this folder. Change those, not this. */\nimport type { Data } from '../shape';\n\nexport const data: Data = ${JSON.stringify(data, null, 1)};\n`,
  );
  const hosting = parse(await readFile(dir + 'hosting.yaml', 'utf8'));
  await writeFile(
    dir + 'gen/hosting.ts',
    `/* Written by example.mjs from hosting.yaml. Change that, not this. */\nexport const hosting: { id: string; name: string; asks: string[]; address: string; new: string; token: string; username: string }[] = ${JSON.stringify(hosting, null, 1)};\n`,
  );
  /* The projects the example workspace lists, apart: the showcase on a clone lists them beside the one it opens from
     its clone, as the showcase in the page does (etalii.adp spec 105), without loading the rest of the example data. */
  await writeFile(
    dir + 'gen/projects.ts',
    `/* Written by example.mjs from workspace.yaml. Change that, not this. */\nexport const listed: { opens: string; closed: string; person: { name: string; email: string; password: string }; projects: { name: string; initials: string; colour: string; path: string; branch: string; about: string; opened: string; asset: boolean }[] } = ${JSON.stringify({ opens: data.workspace.opens, closed: data.workspace.closed, person: { name: data.workspace.user.name, email: data.workspace.user.email, password: data.workspace.password }, projects: data.workspace.projects }, null, 1)};\n`,
  );
  /* What the example parts of the program's service say (etalii.adp spec 109, research R9): the environments and what
     Run starts, and the conversations and words of the agent. The worker carries it where it starts on the examples. */
  await writeFile(
    dir + 'gen/parts.ts',
    `/* Written by example.mjs from status.yaml, workspace.yaml and agent.yaml. Change those, not this. */\nimport type { Data } from '../shape';\n\nexport const parts: { environment: string; environments: Data['status']['environments']; defaultRun: string; problems: Data['status']['problems']; answerMs: number; conversations: Data['agent']['conversations'] } = ${JSON.stringify({ environment: data.workspace.environment, environments: data.status.environments, defaultRun: data.status.defaultRun, problems: data.status.problems, answerMs: data.workspace.answerMs, conversations: data.agent.conversations }, null, 1)};\n`,
  );
  /* One module per folder of the examples, which a page loads only where its storage starts from the example data,
     and the program only where a copy of an example is made: so the examples are in no script every page loads. */
  const gen = dir + 'gen/examples/';
  await rm(gen, { recursive: true, force: true });
  await mkdir(gen, { recursive: true });
  const bundles = bundlesOf(examples);
  for (const [folder, bundle] of Object.entries(bundles))
    await writeFile(
      `${gen}${folder}.ts`,
      `/* Written by example.mjs from examples/${folder}. Change those files, not this. */\nimport type { ExampleFiles } from '../../bundle';\n\nexport const bundle: ExampleFiles = ${JSON.stringify({ files: bundle.files, pictures: Object.fromEntries(Object.entries(pictures).filter(([path]) => path.startsWith(folder + '/'))), pages: await pagesOf(bundle.files) }, null, 1)};\n`,
    );
  /* what each folder is without its files: the worker of the showcase on a clone reads the files from its clone
     (etalii.adp spec 105, FR-013) and so carries none of them */
  await writeFile(
    `${gen}folders.ts`,
    `/* Written by example.mjs: what each folder of the examples is, without its files. */\nexport const FOLDER_FACTS: Record<string, { leads: string[]; project: boolean }> = ${JSON.stringify(
      Object.fromEntries(
        Object.entries(bundles).map(([folder, bundle]) => [folder, { leads: bundle.leads, project: bundle.project }]),
      ),
      null,
      1,
    )};\n`,
  );
  /* the window as the project that opens shows it the first time, by the names of its items: the showcase on a clone
     opens its visitor's first window so (etalii.adp spec 105, FR-003) */
  await writeFile(
    `${gen}window.ts`,
    `/* Written by example.mjs from workbench.yaml. Change that file, not this. */\nexport const FIRST_WINDOW: { selected: string; document: string; tabs: string[]; expanded: string[] } = ${JSON.stringify(
      parse(await readFile(dir + 'workbench.yaml', 'utf8')),
      null,
      1,
    )};\n`,
  );
  await writeFile(
    `${gen}index.ts`,
    `/* Written by example.mjs: the folders of the examples, each loaded as a module of its own when it is asked for. */\nimport type { ExampleFiles } from '../../bundle';\n\nexport const FOLDERS: Record<string, { load: () => Promise<ExampleFiles>; leads: string[]; project: boolean }> = {\n${Object.entries(
      bundles,
    )
      .map(
        ([folder, bundle]) =>
          ` ${JSON.stringify(folder)}: { load: () => import('./${folder}').then(module => module.bundle), leads: ${JSON.stringify(bundle.leads)}, project: ${bundle.project} },`,
      )
      .join('\n')}\n};\n`,
  );
}

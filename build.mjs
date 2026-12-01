/* Builds the pages into dist/: the script of each page from its TypeScript modules, each page in the frame every page
   has, the colours with the light theme where a browser asks for it (frame.mjs), and every other file under src/ as it
   is. It builds nothing when a page reaches past the storage boundary (checks.mjs). */
import { build } from 'esbuild';
import { cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { checkBoundary } from './checks.mjs';
import { framed, themed } from './frame.mjs';

const src = 'src';
const out = 'dist';
/* the script each page loads */
const pages = ['splash/splash', 'login/login', 'projects/projects', 'wizard/wizard', 'ide/main'];
/* the pages, by the way from each to the folder of the start page; the frame they are put in; and the colours */
const roots = {
  'index.html': '',
  'login/index.html': '../',
  'projects/index.html': '../',
  'wizard/index.html': '../',
  'ide/index.html': '../',
};
const frame = 'common/page.html';
const colours = 'common/css/tokens.css';
/* the folder with a folder for every tool */
const tools = 'tools/adp';

const refused = await checkBoundary();
if (refused.length) {
  console.error(refused.join('\n'));
  process.exit(1);
}

await rm(out, { recursive: true, force: true });
/* the storage has nothing a page loads as a file: its contract and its modules are built into the scripts; and neither
   have the tools, whose schemas and relations no page reads and whose style sheets are written as one below */
const unloaded = [src + '/storage', src + '/tools'];
await cp(src, out, {
  recursive: true,
  filter: file =>
    !/\.tsx?$/.test(file) &&
    !unloaded.some(folder => file.replaceAll('\\', '/').startsWith(folder)) &&
    file.replaceAll('\\', '/') !== `${src}/${frame}`,
});
const text = file => readFile(`${src}/${file}`, 'utf8');
for (const [page, root] of Object.entries(roots))
  await writeFile(`${out}/${page}`, framed(await text(frame), await text(page), root));
await writeFile(`${out}/${colours}`, themed(await text(colours)));
/* what each tool draws is styled in its own folder (tools-view.css); a page loads them as one sheet, folder by folder */
const sheet = 'tools-view.css';
const styled = (await readdir(`${src}/${tools}`, { recursive: true }))
  .map(file => file.replaceAll('\\', '/'))
  .filter(file => file.endsWith('/' + sheet))
  .sort();
await mkdir(`${out}/${tools}`, { recursive: true });
await writeFile(
  `${out}/${tools}/tools-views.css`,
  (await Promise.all(styled.map(file => text(`${tools}/${file}`)))).join('\n'),
);

/* A template file (.tsx) is written in JSX, which becomes calls of Preact. It has the name of its module, so a module
   is imported by its name alone and is looked for as a .ts file first, as TypeScript does; a template is imported with
   its extension. */
const shared = {
  outbase: src,
  outdir: out,
  bundle: true,
  resolveExtensions: ['.ts', '.tsx', '.mjs', '.js', '.json'],
  target: 'es2022',
  jsx: 'automatic',
  jsxImportSource: 'preact',
  minify: true,
  sourcemap: true,
  metafile: true,
  logLevel: 'info',
};
/* boot runs in the head of every page, before the first paint, so it is a script of its own that waits for nothing */
const boot = await build({ ...shared, entryPoints: [`${src}/common/boot.ts`], format: 'iife' });
/* The pages are modules that share what they have in common as chunks, so a browser loads the storage once for all of
   them and the start page, which needs none of it, loads none of it. */
const result = await build({
  ...shared,
  entryPoints: pages.map(e => `${src}/${e}.ts`),
  format: 'esm',
  splitting: true,
  chunkNames: 'common/chunks/[hash]',
});

/* Modules may not import each other in a circle: a module in a circle can run before a module it reads from, and then
   finds its names empty. That holds for the modules of the experiment; a package answers for its own. */
const imports = Object.fromEntries(
  [boot, result]
    .flatMap(r => Object.entries(r.metafile.inputs))
    .filter(([file]) => !file.startsWith('node_modules/'))
    .map(([file, input]) => [file, input.imports.map(i => i.path)]),
);
const state = {};
const circle = (file, trail) => {
  if (state[file] === 'done') return null;
  if (state[file] === 'open') return [...trail.slice(trail.indexOf(file)), file];
  state[file] = 'open';
  for (const next of imports[file] ?? []) {
    const found = circle(next, [...trail, file]);
    if (found) return found;
  }
  state[file] = 'done';
  return null;
};
for (const file of Object.keys(imports)) {
  const found = circle(file, []);
  if (found) {
    console.error('Modules import each other in a circle:\n  ' + found.join('\n  -> '));
    process.exit(1);
  }
}

/* the start page stays light: nothing of the storage but what is kept in this browser, and the few lines on a text
   that a page and the storage share */
const light = [`${src}/storage/local.ts`, `${src}/storage/text.ts`];
const heavy = Object.keys(result.metafile.outputs[`${out}/splash/splash.js`].inputs)
  .concat(
    result.metafile.outputs[`${out}/splash/splash.js`].imports.flatMap(i =>
      Object.keys(result.metafile.outputs[i.path]?.inputs ?? {}),
    ),
  )
  .filter(f => f.startsWith(`${src}/storage/`) && !light.includes(f));
if (heavy.length) {
  console.error('The start page loads the storage:\n  ' + heavy.join('\n  '));
  process.exit(1);
}

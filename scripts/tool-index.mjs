/* Packages the tools that can be loaded in another version (tool-modules.mjs, loadableTools: the user portal's sets) as
   the build ships them (etalii.adp spec 116, part I, T041): each at the version Plicea comes with, in
   dist/pages/tools/packages/<tool>@<version>/ as tool-package.mjs makes a package, with its settings schema beside it, and
   dist/pages/tools/packages/index.json, which says of each what the catalogue shows before its code is loaded: its type, set, place,
   label, icon, what it accepts, its settings schema and where its package is. System tools, the base set and the
   administration portal's tools stay bundled. node scripts/tool-index.mjs [--out <folder>] */
import { build } from 'esbuild';
import { existsSync } from 'node:fs';
import { copyFile, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';

import { packageTool } from './tool-package.mjs';
import { loadableTools } from './tool-modules.mjs';

/* the version every tool Plicea comes with is at (src/tools/loaded.ts, COMES_WITH) */
const COMES_WITH = '0.0.1';

/* what a tool's tool.ts says, read by running it: its kind and its place */
async function kindOf(folder) {
  const file = ['tool.ts', 'kind.ts', 'disk/kind.ts'].map(one => join(folder, one)).find(one => existsSync(one));
  if (!file) return undefined;
  const made = await build({
    entryPoints: [file],
    bundle: true,
    format: 'esm',
    platform: 'node',
    write: false,
    logLevel: 'silent',
  });
  const read = await import(`data:text/javascript;base64,${Buffer.from(made.outputFiles[0].text).toString('base64')}`);
  return { kind: read.kind, at: read.tool?.at ?? read.at };
}

/* writes the packages and the index into out, and answers the index */
export async function writeToolIndex(root, out, { plicea = 'dev' } = {}) {
  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });
  const tools = [];
  for (const folder of loadableTools(root)) {
    const said = await kindOf(folder);
    if (!said) continue;
    /* a tool without a kind is packaged too, and says only what it is (etalii.adp spec 113, FR-007) */
    const { kind, at } = said;
    const tool = basename(folder);
    const into = join(out, `${tool}@${COMES_WITH}`);
    const made = await packageTool(folder, COMES_WITH, join(out, '.making'), { plicea });
    await rename(made, into);
    const schema = join(folder, 'settings-schema.json');
    if (existsSync(schema)) await copyFile(schema, join(into, 'settings-schema.json'));
    tools.push({
      tool,
      ...(kind ? { type: `adp/${kind.name}` } : {}),
      version: COMES_WITH,
      set: relative(join(root, 'src', 'tools'), dirname(folder))
        .split(sep)
        .join('/'),
      ...(at !== undefined ? { at } : {}),
      ...(kind ? { label: kind.label, icon: kind.icon, accepts: kind.takes ?? [] } : {}),
      ...(existsSync(schema) ? { settingsSchema: `${tool}@${COMES_WITH}/settings-schema.json` } : {}),
      package: `${tool}@${COMES_WITH}/`,
    });
  }
  await rm(join(out, '.making'), { recursive: true, force: true });
  /* the schemas the settings schemas of a set's tools are made of, which are no tool's own */
  const commonSchemas = [];
  for (const set of new Set(tools.map(one => one.set))) {
    const common = join(root, 'src', 'tools', set, 'tools-settings-common-schema.json');
    if (!existsSync(common)) continue;
    const name = `${set.replaceAll('/', '-')}.settings-common-schema.json`;
    await copyFile(common, join(out, name));
    commonSchemas.push(name);
  }
  const index = { plicea, tools, ...(commonSchemas.length ? { commonSchemas } : {}) };
  await writeFile(join(out, 'index.json'), JSON.stringify(index, null, 2) + '\n');
  /* the same as a module, with what each package's tool.json and the settings schemas say, which the program, the
     online version's worker and the shared view load the packages by (src/tools/packaged.ts) */
  const said = {};
  for (const one of tools) said[one.package] = JSON.parse(await readFile(join(out, one.package, 'tool.json'), 'utf8'));
  const schemas = {};
  for (const path of [...commonSchemas, ...tools.flatMap(one => (one.settingsSchema ? [one.settingsSchema] : []))])
    schemas[path] = JSON.parse(await readFile(join(out, path), 'utf8'));
  await writeFile(join(out, 'index.js'), `export default ${JSON.stringify({ ...index, said, schemas })};\n`);
  return index;
}

if (process.argv[1]?.endsWith('tool-index.mjs')) {
  const given = process.argv.slice(2);
  const at = given.indexOf('--out');
  const out = resolve(at >= 0 ? given[at + 1] : 'dist/pages/tools/packages');
  let plicea = 'dev';
  try {
    plicea = JSON.parse(await readFile('package.json', 'utf8')).version ?? 'dev';
  } catch {
    /* a Plicea without a version of its own is dev */
  }
  const started = Date.now();
  const { tools } = await writeToolIndex(resolve('.'), out, { plicea });
  console.log(`${tools.length} tools packaged into ${out} in ${((Date.now() - started) / 1000).toFixed(1)} s`);
}

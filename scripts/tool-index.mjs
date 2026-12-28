/* Packages the tools of every set (tool-modules.mjs, packagedTools) as the build ships them (etalii.adp spec 116, part I,
   T041): each at the version Plicea comes with, in
   dist/pages/tools/packages/<tool>@<version>/ as tool-package.mjs makes a package, with its settings schema beside it, and
   dist/pages/tools/packages/index.json, which says of each what the catalogue shows before its code is loaded: its type, set, place,
   label, icon, what it accepts, its settings schema and where its package is. The program, the online version's worker
   and the shared view load the service side of every one of them, and a page the code for the pages of every one, as
   page.js says them with their set (src/core/client/portal/page-tools-given.ts). node scripts/tool-index.mjs
   [--out <folder>] [--plicea <version>] */
import { build } from 'esbuild';
import { existsSync, readdirSync } from 'node:fs';
import { copyFile, mkdir, readFile, rename, rm } from 'node:fs/promises';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { readText, readTextNow, writeText } from './files.mjs';
import { textOrder } from './order.mjs';
import { packageTool } from './tool-package.mjs';
import { LOADABLE, lentModules, packagedTools } from './tool-modules.mjs';
import { diskPartsOf } from './tool-needs.mjs';

/* what a tool's tool.ts says, read by running it: its kind and its place */
async function kindOf(folder) {
  const file = ['tool.ts', 'kind.ts', 'disk/kind.ts'].map(one => join(folder, one)).find(one => existsSync(one));
  if (!file) {
    return undefined;
  }
  const made = await build({
    /* a module is read by its name as its .ts file, a template only by its extension (README, Templates) */
    resolveExtensions: ['.ts', '.tsx', '.mjs', '.js', '.json'],
    entryPoints: [file],
    bundle: true,
    format: 'esm',
    platform: 'node',
    write: false,
    logLevel: 'silent',
  });
  const read = await import(`data:text/javascript;base64,${Buffer.from(made.outputFiles[0].text).toString('base64')}`);
  return { kind: read.kind, at: read.tool?.at ?? read.at, system: !!(read.tool?.system || read.kind?.system) };
}

/* the members a statement of a tool's side says (export const tool = { ... }), as text */
const membersOf = file =>
  existsSync(file) ? (/export const tool = \{([^}]*)\}/.exec(readTextNow(file))?.[1] ?? '') : '';

/* the language a tool's files are highlighted as, read by running its client/language.ts, which holds data alone: its
   comment as the source and flags of its pattern, as JSON holds it (src/core/loader/client/page-packages.ts, languageOf) */
async function languageIn(folder) {
  const file = join(folder, 'client', 'language.ts');
  if (!existsSync(file)) {
    throw new Error(`${folder}/client/client.ts says a language, which is not in its client/language.ts`);
  }
  const made = await build({
    /* a module is read by its name as its .ts file, a template only by its extension (README, Templates) */
    resolveExtensions: ['.ts', '.tsx', '.mjs', '.js', '.json'],
    entryPoints: [file],
    bundle: true,
    format: 'esm',
    platform: 'node',
    write: false,
    logLevel: 'silent',
  });
  const { language } = await import(
    `data:text/javascript;base64,${Buffer.from(made.outputFiles[0].text).toString('base64')}`
  );
  return { ...language, comment: { source: language.comment.source, flags: language.comment.flags } };
}

/* What a page knows of a tool before its code came, and which parts its code for the pages has (src/core/loader/
   client/page-packages.ts, PageSaid): read from the files of its folder, as tools.mjs gathers them. */
async function pageSaidOf(folder, said, kind) {
  const client = membersOf(join(folder, 'client', 'client.ts'));
  const service = membersOf(join(folder, 'service', 'service.ts'));
  const has = existsSync(join(folder, 'client', 'client.ts'));
  const disk = diskPartsOf(folder).map(([part]) => part);
  const page = {
    client: said.client,
    ...(said.style ? { style: said.style } : {}),
    ...(said.imports?.client && Object.keys(said.imports.client).length ? { imports: said.imports.client } : {}),
    views: has && !!kind,
    /* a tool with a kind may add ways to the kinds of others too, as code-net-project-structure does */
    adds: has && (!kind || /\badds\b/.test(client)),
    form: disk.includes('form'),
    reads: existsSync(join(folder, 'client', 'reads.ts')),
    shares: /\bcollaborate\b/.test(service),
    holds: /\binside\b/.test(service),
    links: /\blinked\b/.test(client),
    unnamed: disk.includes('unnamed'),
    part: existsSync(join(folder, 'client', 'part.ts')),
  };
  for (const [name, value] of Object.entries(page)) {
    if (value === false) {
      Reflect.deleteProperty(page, name);
    }
  }
  if (/\blanguage\b/.test(client)) {
    page.language = await languageIn(folder);
  }
  return page;
}

/* writes the packages and the index into out, and answers the index */
export async function writeToolIndex(root, out, { plicea = 'dev', metafiles } = {}) {
  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });
  /* the small pictures of the tools, in a folder among the packages that is none */
  const pictures = join(out, 'pictures');
  const tools = [];
  /* found once for all of them: it reads the code of every tool, which took most of the time when each found it anew */
  const lent = lentModules(resolve('.'));
  for (const folder of packagedTools(root)) {
    const said = await kindOf(folder);
    if (!said) {
      continue;
    }
    /* a tool without a kind is packaged too, and says only what it is (etalii.adp spec 113, FR-007) */
    const { kind, at, system } = said;
    /* the folder is that of the tool's version, in the tool's own: src/tools/<set>/<tool>/<version>/ */
    const tool = basename(dirname(folder));
    const version = basename(folder);
    const into = join(out, `${tool}@${version}`);
    const made = await packageTool(folder, version, join(out, '.making'), {
      plicea,
      metafiles,
      lent,
    });
    await rename(made, into);
    const schema = join(folder, 'settings-schema.json');
    if (existsSync(schema)) {
      await copyFile(schema, join(into, 'settings-schema.json'));
    }
    /* its small picture, which the New Project wizard shows where the tool is pointed at (etalii.adp spec 127,
       docs/screenshots/small.mjs): among the packages and by the tool's folder alone, since the wizard knows no version */
    const docs = join(folder, 'docs');
    const small = existsSync(docs)
      ? readdirSync(docs)
          .filter(name => name.endsWith('.small.webp'))
          .sort(textOrder)[0]
      : undefined;
    if (small) {
      await mkdir(pictures, { recursive: true });
      await copyFile(join(docs, small), join(pictures, `${tool}.webp`));
    }
    const told = JSON.parse(await readText(join(into, 'tool.json')));
    tools.push({
      tool,
      ...(kind ? { type: `adp/${kind.name}`, name: kind.name, called: kind.called } : {}),
      version: version,
      set: relative(join(root, 'src', 'tools'), dirname(dirname(folder)))
        .split(sep)
        .join('/'),
      ...(at !== undefined ? { at } : {}),
      /* a tool of the user portal that is no system tool can be taken out of an installed Plicea by removing its
         package's folder (src/desktop/after-pack.mjs, takenFrom of src/core/loader/packaged.ts) */
      ...(!system && LOADABLE.some(set => resolve(folder).startsWith(resolve(root, set) + sep))
        ? { removable: true }
        : {}),
      ...(kind ? { label: kind.label, icon: kind.icon, accepts: kind.takes ?? [] } : {}),
      ...(existsSync(schema) ? { settingsSchema: `${tool}@${version}/settings-schema.json` } : {}),
      package: `${tool}@${version}/`,
      /* what a page knows of it before its code came */
      ...(told.client ? { page: await pageSaidOf(folder, told, kind) } : {}),
    });
  }
  await rm(join(out, '.making'), { recursive: true, force: true });
  /* the schema the settings schemas of the tools of every set are made of, which is no tool's own */
  const commonSchemas = [];
  const common = join(root, 'src', 'tools', 'tools-settings-common-schema.json');
  if (existsSync(common)) {
    const name = 'tools-settings-common-schema.json';
    await copyFile(common, join(out, name));
    commonSchemas.push(name);
  }
  const index = { plicea, tools, ...(commonSchemas.length ? { commonSchemas } : {}) };
  await writeText(join(out, 'index.json'), JSON.stringify(index, null, 2) + '\n');
  /* the same as a module, with what each package's tool.json and the settings schemas say, which the program, the
     online version's worker and the shared view load the packages by (src/core/loader/packaged.ts) */
  const said = {};
  for (const one of tools) {
    said[one.package] = JSON.parse(await readText(join(out, one.package, 'tool.json')));
  }
  const schemas = {};
  for (const path of [...commonSchemas, ...tools.flatMap(one => (one.settingsSchema ? [one.settingsSchema] : []))]) {
    schemas[path] = JSON.parse(await readText(join(out, path)));
  }
  await writeText(join(out, 'index.js'), `export default ${JSON.stringify({ ...index, said, schemas })};\n`);
  /* what a page reads of them before it loads any (src/core/loader/client/page-packages.ts), as a module of its own, so that
     a page takes in neither the tool.json of each nor the settings schemas */
  const page = tools.map(({ tool, version, name, called, set, package: at, page: said }) => ({
    tool,
    version,
    set,
    ...(name ? { name, called } : {}),
    package: at,
    ...(said ? { page: said } : {}),
  }));
  await writeText(join(out, 'page.js'), `export default ${JSON.stringify({ tools: page })};\n`);
  return index;
}

if (process.argv[1]?.endsWith('tool-index.mjs')) {
  const given = process.argv.slice(2);
  const at = given.indexOf('--out');
  const out = resolve(at >= 0 ? given[at + 1] : 'dist/pages/tools/packages');
  /* --plicea <version>: the version of Plicea the packages say they were made with, as the program that takes them
     says it (src/core/service/workspace/tools/tool-loading.ts, rebuildOwn), so that a package that did not change is the same */
  const named = given.indexOf('--plicea');
  let plicea = named >= 0 ? given[named + 1] : undefined;
  try {
    plicea ??= JSON.parse(await readFile('package.json', 'utf8')).version ?? 'dev';
  } catch {
    /* a Plicea without a version of its own is dev */
    plicea = 'dev';
  }
  const started = Date.now();
  const { tools } = await writeToolIndex(resolve('.'), out, { plicea });
  console.log(`${tools.length} tools packaged into ${out} in ${((Date.now() - started) / 1000).toFixed(1)} s`);
}

/* Makes a package of a version of a tool (src/core/loader/loaded.ts): node scripts/tool-package.mjs <folder of the tool> --version
   <version> --out <folder> [--npm]. The tool's folder is one of src/tools/<set>/, as Plicea's own tools are, and its code is read from its folder of that version (src/tools/<set>/<tool>/<version>/), or of its newest where it has none of that version; the package is
   written to <folder>/<tool>/: tool.json, with the tools it depends on, client.js with what the pages read of it, service.js with what the service
   reads, serve.js with the services of the storage contract it answers where it answers any, worker.js with its work beside the service where it does any, and style.css with its styles where it has any. Put that folder in a folder Plicea looks in, or commit it at
   the root of a repository with the tag <tool>@<version>, and Plicea finds that version of the tool (the settings
   toolLocations.folders and toolLocations.repositories).

   What the tool imports of what is not its own is not copied into the package: Plicea lends it (tool-modules.mjs), so
   that the package runs with the page and the service that load it. A package of npm that Plicea does not lend is
   copied in. */
import { packageTexts } from './package-texts.mjs';
import { folderTexts } from './folder-texts.mjs';
import { pliceaSources } from './plicea-sources.mjs';
import { build } from 'esbuild';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { basename, join, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readTextNow, writeTextNow } from './files.mjs';
import { lentModules, lentName, offeredFaces, reachedAs, resolved } from './tool-modules.mjs';
import { diskPartsOf, needsIn, runsOnIn, statementOf, toolSource } from './tool-needs.mjs';
import { textOrder } from './order.mjs';
import { statementsIn } from './statements.mjs';

const ROOT = resolve('.');
/* what each side's code holds of the tool, by the names src/core/loader/loaded.ts reads, from whichever file has it */
const EXPORTS = {
  client: [
    ['tool', ['tool.ts']],
    ['client', ['client/client.ts', 'client/tool.ts']],
    ['service', ['service/service.ts', 'service/tool.ts']],
    ['reads', ['client/reads.ts']],
    /* what it adds to the page besides views of its items */
    ['part', ['client/part.ts']],
  ],
  service: [
    ['tool', ['tool.ts']],
    ['service', ['service/service.ts', 'service/tool.ts']],
    ['reads', ['client/reads.ts']],
    /* how the service reads a document that is the files of a folder, where it reads with a parser for Node */
    ['reader', ['disk/html.ts']],
  ],
  /* the services of the storage contract it answers, which the program and the online version's worker hand it
     (src/core/platform/service/store-host.ts) and no page runs */
  serve: [['serve', ['service/serve.ts']]],
};
/* its work beside the service (src/core/platform/service/tool-work.ts), and what serves it in the worker */
const WORK = 'worker/worker.ts';
/* what writes what a tool carries beside its code (packageTool) */
const ASSETS = 'assets.mjs';
const WORK_SERVED = 'src/core/platform/service/tool-work-served';
const NAMED = {
  tool: 'tool',
  client: 'tool',
  service: 'tool',
  reads: 'reads',
  reader: 'reader',
  serve: 'serve',
  part: 'part',
};

/* the code that asks Plicea for a module it lends, in place of the module */
const lending = name => `const lent = globalThis.__pliceaModules && globalThis.__pliceaModules[${JSON.stringify(name)}];
if (!lent) throw new Error(${JSON.stringify(`This Plicea does not lend ${name}, which this version of the tool needs.`)});
module.exports = Object.assign({}, lent, { __esModule: true });`;
/* The same for a package of npm that the code imports only when it is first asked for (import()), which the build makes
   a chunk of its own: a chunk gives what it exports by name, so the module is written as one that exports each name the
   package has, read from the package here; one written as above would give only its default. */
const lendingByName = (
  name,
  names,
) => `const lent = globalThis.__pliceaModules && globalThis.__pliceaModules[${JSON.stringify(name)}];
if (!lent) throw new Error(${JSON.stringify(`This Plicea does not lend ${name}, which this version of the tool needs.`)});
export default lent.default;
export const { ${names.join(', ')} } = lent;`;
const namesOf = new Map();
async function exportedBy(name) {
  if (!namesOf.has(name)) {
    const module = await import(pathToFileURL(createRequire(join(ROOT, 'package.json')).resolve(name)).href);
    namesOf.set(
      name,
      Object.keys(module).filter(one => one !== 'default' && /^[A-Za-z_$][\w$]*$/.test(one)),
    );
  }
  return namesOf.get(name);
}

function lend(folder, lent, side, { external = false } = {}) {
  const own = folder + sep;
  return {
    name: 'lend',
    setup(on) {
      on.onResolve({ filter: /.*/ }, args => {
        if (args.kind === 'entry-point' || args.namespace === 'lent' || args.namespace === 'lent-later') {
          return undefined;
        }
        if (args.path.startsWith('.')) {
          const reached = resolved(join(args.resolveDir, 'x.ts'), args.path);
          if (!reached) {
            return undefined;
          }
          if (reached.startsWith(own)) {
            return { path: reached };
          }
          const as = reachedAs(ROOT, reached, side);
          const name = lentName(ROOT, reached);
          /* the public face of another tool comes from the version of that tool that runs */
          if (as.tool) {
            return external ? { path: name, external: true } : { path: name, namespace: 'lent' };
          }
          if (!lent.has(name)) {
            throw new Error(`${name} is not the tool's own and Plicea does not lend it (tool-modules.mjs).`);
          }
          return external ? { path: name, external: true } : { path: name, namespace: 'lent' };
        }
        if (!lent.has(args.path)) {
          return undefined;
        }
        if (external) {
          return { path: args.path, external: true };
        }
        return { path: args.path, namespace: args.kind === 'dynamic-import' ? 'lent-later' : 'lent' };
      });
      on.onLoad({ filter: /.*/, namespace: 'lent' }, args => ({ contents: lending(args.path), loader: 'js' }));
      on.onLoad({ filter: /.*/, namespace: 'lent-later' }, async args => {
        const names = await exportedBy(args.path).catch(() => undefined);
        return { contents: names ? lendingByName(args.path, names) : lending(args.path), loader: 'js' };
      });
    },
  };
}

/* What code bundled with what is lent left out takes of each lent module: the names of its imports, 'default' for a
   default import and '*' for a module taken whole, by module, in the order of their names. */
export function takenIn(code) {
  const taken = new Map();
  const take = (module, names) => {
    const has = taken.get(module) ?? new Set();
    for (const name of names) {
      has.add(name);
    }
    taken.set(module, has);
  };
  for (const { word, takes: clause, module } of statementsIn(code)) {
    if (word !== 'import') {
      continue;
    }
    const names = [];
    const named = /\{([^{}]*)\}/.exec(clause);
    if (named) {
      for (const one of named[1].split(',')) {
        const name = one
          .trim()
          .split(/(?<!\s)\s+as\s+/)[0]
          ?.trim();
        if (name) {
          names.push(name.replace(/^["']|["']$/g, ''));
        }
      }
    }
    const rest = clause
      .replace(/\{[^{}]*\}/, '')
      .split(',')
      .map(one => one.trim())
      .filter(Boolean);
    for (const one of rest) {
      names.push(one.startsWith('*') ? '*' : 'default');
    }
    take(module, names);
  }
  return Object.fromEntries(
    [...taken.keys()].sort(textOrder).map(module => [module, [...taken.get(module)].sort(textOrder)]),
  );
}

/* What a side's code of the tool holds, as the text of a module in the tool's folder: what each of its files says by
   the names src/core/loader/loaded.ts reads, and the public faces it offers other tools (src/core/loader/loaded.ts, lendFaces). A
   package is bundled from it, and so are the tools the tests run with, from their folders (tool-sources.mjs). */
export function sideEntry(folder, side, root = ROOT) {
  const lines = EXPORTS[side].flatMap(([name, candidates]) => {
    const file = candidates.find(one => existsSync(join(folder, one)));
    if (!file) {
      return [];
    }
    /* the statement is what its tool.ts says with what its disk/ folder adds (tool-needs.mjs, DISK_PARTS) */
    if (name === 'tool' && file === 'tool.ts') {
      const parts = diskPartsOf(folder);
      return [
        `import { tool as said } from './tool';`,
        ...parts.map(([part, from]) => `import { ${part} as ${part}_part } from './${from}';`),
        `export const tool = { ...said${parts.map(([part]) => `, ${part}: ${part}_part`).join('')} };`,
      ];
    }
    return [`export { ${NAMED[name]} as ${name} } from './${file.replace(/\.tsx?$/, '')}';`];
  });
  /* the public faces it offers other tools, by the name they import them by (src/core/loader/loaded.ts, lendFaces) */
  const faces = offeredFaces(root, folder, side);
  lines.push(
    ...faces.map((one, at) => `import * as face_${at} from './${one}';`),
    `export const faces = { ${faces.map((one, at) => `${JSON.stringify(lentName(root, join(folder, `${one}.ts`)))}: face_${at}`).join(', ')} };`,
  );
  return lines;
}

/* Writes worker.js, the tool's work with what serves it in a worker (src/core/platform/service/tool-work-served.ts), as
   one script that asks nothing of Plicea and imports nothing: the program runs its text in a thread, and a page starts
   a worker from it, where Plicea lends no module. So it may import its own files, types and packages of npm alone. */
function packageWork(folder, into) {
  const served = JSON.stringify(join(ROOT, WORK_SERVED).split(sep).join('/'));
  const serves = `import { work } from './${WORK.replace(/\.ts$/, '')}';
import { serveWork } from ${served};
serveWork(work);`;
  return build({
    ...workOptions(folder, serves),
    format: 'iife',
    minify: true,
    outfile: join(into, 'worker.js'),
    metafile: true,
  });
}

/* The work itself, for a unit test that does it in its own thread: made of the tool's folder as the package is, since a
   package of npm may be written for a bundler alone, whose modules Node.js cannot load as they are. */
export async function workOf(folder) {
  const into = mkdtempSync(join(tmpdir(), 'plicea-work-'));
  try {
    const outfile = join(into, 'work.mjs');
    await build({
      ...workOptions(folder, `export { work } from './${WORK.replace(/\.ts$/, '')}';`),
      format: 'esm',
      outfile,
    });
    return (await import(pathToFileURL(outfile).href)).work;
  } finally {
    rmSync(into, { recursive: true, force: true });
  }
}

/* how the code of a worker is bundled, from an entry that takes the tool's work */
function workOptions(folder, contents) {
  const own = resolve(folder) + sep;
  return {
    /* a module is read by its name as its .ts file, a template only by its extension (README, Templates) */
    resolveExtensions: ['.ts', '.tsx', '.mjs', '.js', '.json'],
    stdin: {
      contents,
      resolveDir: folder,
      loader: 'ts',
      sourcefile: 'worker.ts',
    },
    bundle: true,
    platform: 'browser',
    target: 'es2022',
    legalComments: 'none',
    logLevel: 'silent',
    /* it runs in a thread of the program and in a worker of a browser alike, and reaches no file in either: a package
       that asks which of both it is in is told that it is in a browser, whose global scope is globalThis */
    define: { 'process.browser': 'true', global: 'globalThis' },
    /* a package that asks Node for its files only after it found that it runs in Node, as Bridge.NET does, keeps that ask:
       a worker never comes there */
    external: ['fs'],
    plugins: [
      packageTexts({ root: ROOT }),
      pliceaSources({ root: ROOT }),
      {
        name: 'own',
        setup(on) {
          on.onResolve({ filter: /^\./ }, args => {
            const reached = resolved(join(args.resolveDir, 'x.ts'), args.path);
            if (reached && args.importer.startsWith(own) && !reached.startsWith(own)) {
              throw new Error(
                `${lentName(ROOT, reached)} is not the tool's own: the code of a worker takes nothing of Plicea or of another tool.`,
              );
            }
            return undefined;
          });
        },
      },
    ],
  };
}

/* writes the package of the tool in folder at version into out, and says where: of both sides, or of the service's alone
   for a tool whose code for the pages comes with them (the administration portal's and the base's, tool-index.mjs).
   lent is what Plicea lends (tool-modules.mjs), given by who packages many tools: finding it reads the code of every tool.
   With npm, it is a package of npm as well: the tool's package.json at that version (tool-npm.mjs), its settings
   schema, its docs/ folder and its readme as README.md beside what Plicea loads, ready for npm pack. */
export async function packageTool(
  given,
  version,
  out,
  { plicea = 'dev', metafiles, sides = ['client', 'service', 'serve'], npm = false, lent = lentModules(ROOT) } = {},
) {
  const source = toolSource(given, version);
  if (!source) {
    throw new Error(`${given} has no tool.ts: it is no folder of a tool.`);
  }
  const { tool, folder } = source;
  const into = join(out, tool);
  mkdirSync(into, { recursive: true });
  const files = {};
  const imports = {};
  for (const side of sides) {
    /* a side the tool has no code of has no file */
    if (!EXPORTS[side].some(([, candidates]) => candidates.some(one => existsSync(join(folder, one))))) {
      continue;
    }
    const lines = sideEntry(folder, side);
    const options = {
      stdin: { contents: lines.join('\n'), resolveDir: folder, loader: 'ts', sourcefile: `${side}.ts` },
      bundle: true,
      format: 'esm',
      platform: side === 'client' ? 'browser' : 'node',
      target: 'es2022',
      jsx: 'automatic',
      jsxImportSource: 'preact',
      /* The program runs a package's service side as the body of a function, where import.meta is no word
         (src/service/adp-workspace.ts): a package that asks for the address of its own module, as libxml2-wasm does to
         make a require of Node's modules, is given one, which names no file of its own, since it reads none. It is an
         absolute address on the system it runs on, so on Windows one with a drive. */
      ...(side !== 'client'
        ? {
            define: { 'import.meta.url': 'PLICEA_PACKAGE_URL' },
            banner: {
              js: "var PLICEA_PACKAGE_URL = typeof process === 'object' && process.platform === 'win32' ? 'file:///C:/plicea/tools/package.js' : 'file:///plicea/tools/package.js';",
            },
          }
        : {}),
      /* The worker of the online version runs the service side as the program does, so the package must not take the
         build of fflate that asks Node for its modules. */
      alias: { fflate: 'fflate/browser' },
      logLevel: 'silent',
    };
    /* what the code takes of what Plicea lends, read from the code bundled with the lent modules left as imports */
    const taking = await build({
      /* a module is read by its name as its .ts file, a template only by its extension (README, Templates) */
      resolveExtensions: ['.ts', '.tsx', '.mjs', '.js', '.json'],
      ...options,
      write: false,
      plugins: [folderTexts({ none: true }), lend(resolve(folder), new Set(lent[side]), side, { external: true })],
    });
    imports[side] = takenIn(taking.outputFiles[0].text);
    /* A page loads what the code of a package imports only when it is first asked for as chunks of their own beside
       client.js, so that a library that draws or checks with a large package, as mil-sym-ts does, costs a page nothing
       until it draws: a collaboration that starts brings how every kind is shared, which loads each package's
       client.js. The program runs the service side as one file (src/service/adp-workspace.ts). */
    const split = side === 'client';
    const made = await build({
      /* a module is read by its name as its .ts file, a template only by its extension (README, Templates) */
      resolveExtensions: ['.ts', '.tsx', '.mjs', '.js', '.json'],
      ...options,
      ...(split
        ? { outdir: into, splitting: true, entryNames: '[name]', chunkNames: 'client-[hash]' }
        : { outfile: join(into, `${side}.js`) }),
      metafile: Boolean(metafiles) || split,
      plugins: [folderTexts({ none: side === 'client' }), lend(resolve(folder), new Set(lent[side]), side)],
    });
    /* what the package has code of, for the list of the open-source software Plicea is made of (open-source.mjs) */
    if (metafiles && made.metafile) {
      metafiles.push(made.metafile);
    }
    files[side] = `${side}.js`;
    if (split) {
      /* esbuild names the entry it read from stdin stdin.js, which no chunk imports; what is imported when it is asked
         for is an entry to esbuild too */
      const outputs = Object.entries(made.metafile.outputs);
      const entry = outputs.find(([path, output]) => output.entryPoint && basename(path) === 'stdin.js')?.[0];
      if (!entry) {
        throw new Error(`${tool}: the build made no client.js`);
      }
      renameSync(entry, join(into, 'client.js'));
      const chunks = outputs
        .map(([path]) => path)
        .filter(path => path !== entry && path.endsWith('.js'))
        .map(path => basename(path))
        .sort(textOrder);
      for (const chunk of chunks) {
        if (readTextNow(join(into, chunk)).includes(basename(entry))) {
          throw new Error(`${tool}: the chunk ${chunk} imports the entry of the package`);
        }
      }
      if (chunks.length) {
        files.chunks = chunks;
      }
    }
  }
  if (existsSync(join(folder, WORK))) {
    const made = await packageWork(folder, into);
    metafiles?.push(made.metafile);
    files.worker = 'worker.js';
  }
  /* the styles of its views, as the page gathers them of every tool */
  const styles =
    sides.includes('client') && existsSync(join(folder, 'client'))
      ? readdirSync(join(folder, 'client'))
          .filter(one => one.endsWith('.css'))
          .sort(textOrder)
          .map(one => readTextNow(join(folder, 'client', one)))
      : [];
  if (styles.length) {
    writeTextNow(join(into, 'style.css'), styles.join('\n'));
    files.style = 'style.css';
  }
  /* what the tool carries beside its code, which its assets.mjs writes into the package's assets/ folder, as the runtime
     a library loads in a worker of the page (library-jupyter's Python in the page) */
  if (existsSync(join(folder, ASSETS))) {
    const { writeAssets } = await import(pathToFileURL(join(folder, ASSETS)).href);
    await writeAssets(join(into, 'assets'), { root: ROOT });
  }
  /* the tools it depends on, as its tool.ts says, which Plicea holds to the versions it runs before it runs this one */
  const needs = needsIn(statementOf(folder));
  /* where it can run, which it alone says */
  const runsOn = runsOnIn(statementOf(folder));
  writeTextNow(
    join(into, 'tool.json'),
    JSON.stringify(
      { tool, version, plicea, ...files, ...(needs.length ? { needs } : {}), ...(runsOn ? { runsOn } : {}), imports },
      null,
      2,
    ) + '\n',
  );
  if (npm) {
    const manifest = JSON.parse(readTextNow(join(folder, 'package.json')));
    writeTextNow(join(into, 'package.json'), JSON.stringify({ ...manifest, version }, null, 2) + '\n');
    for (const one of ['settings-schema.json', 'docs']) {
      if (existsSync(join(folder, one))) {
        cpSync(join(folder, one), join(into, one), { recursive: true });
      }
    }
    /* npm shows the README.md at the root of a package: the tool's readme, its images where the package has them */
    const readme = join(folder, 'docs', 'readme.md');
    if (existsSync(readme)) {
      writeTextNow(
        join(into, 'README.md'),
        readFileSync(readme, 'utf8').replace(/(!\[[^\]]*\]\()(?![a-z]+:|\/)([^)]+\))/g, '$1docs/$2'),
      );
    }
  }
  return into;
}

if (process.argv[1]?.endsWith('tool-package.mjs')) {
  const given = process.argv.slice(2);
  const option = name => {
    const at = given.indexOf(name);
    return at >= 0 ? given[at + 1] : undefined;
  };
  const folder = given.find((one, at) => !one.startsWith('--') && !given[at - 1]?.startsWith('--'));
  const version = option('--version');
  const out = option('--out');
  if (!folder || !version || !out) {
    console.error('node scripts/tool-package.mjs <folder of the tool> --version <version> --out <folder> [--npm]');
    process.exit(2);
  }
  let plicea = 'dev';
  try {
    plicea = JSON.parse(readFileSync('package.json', 'utf8')).version ?? 'dev';
  } catch {
    /* a Plicea without a version of its own is dev */
  }
  console.log(await packageTool(resolve(folder), version, resolve(out), { plicea, npm: given.includes('--npm') }));
}

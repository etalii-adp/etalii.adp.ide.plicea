/* Builds the pages into dist/pages/ and the program into dist/workspace/: the script of each page from its TypeScript modules, each page in the frame every page
   has, the colors with the light theme where a browser asks for it (frame.mjs), and every other file under src/core/client/ as it
   is. It writes what is generated again before it builds, and builds nothing when a page reaches past the storage
   boundary (checks.mjs). */
import { build } from 'esbuild';
import { existsSync } from 'node:fs';
import { cp, mkdir, readdir, readFile, rm } from 'node:fs/promises';
import { posix, resolve } from 'node:path';
import { readText, writeText } from './files.mjs';
import { checkBoundary } from './checks.mjs';
import { examplesArchive } from './example.mjs';
import { framed, themed, workspacePage } from './frame.mjs';
import { bundledFolders, openSource, writeOpenSource } from './open-source.mjs';
import { runProgram } from './programs.mjs';
import { steps } from './steps.mjs';
import { writeToolIndex } from './tool-index.mjs';
import { LOADABLE } from './tool-modules.mjs';
import { versionOf, versionless } from './tool-needs.mjs';
import { toolSources } from './tools.mjs';
import { textOrder } from './order.mjs';
import { nonEmpty } from './non-empty.mjs';

/* the pages: everything a browser loads is under src/core/client/; the storage and the service are built into them */
const src = 'src/core/client';
const out = 'dist/pages';
/* the one folder the build writes into: the pages (out) and the program (below) */
const buildRoot = 'dist';
/* the script each page loads */
const pages = [
  'splash/splash',
  'login/login',
  'projects/projects',
  'wizard/wizard',
  'ide/main',
  'admin/main',
  'collaborate/main',
  'offline/offline',
];
/* the pages, by the way from each to the folder of the start page; the frame they are put in; and the colors */
const roots = {
  'index.html': '',
  'login/index.html': '../',
  'projects/index.html': '../',
  'wizard/index.html': '../',
  'ide/index.html': '../',
  'admin/index.html': '../',
  'collaborate/index.html': '../',
  /* the page of a portal that is not set up is answered at every address of the portal, so what it loads is named
     from the root of the program */
  'offline/index.html': '/',
};
const frame = 'portal/page.html';
const colors = 'portal/css/tokens.css';
/* the folders of the tool sets (src/tools/<set>/), with a folder for every tool, and where the pages load the style
   sheet of each set from: those of ADP, and those of the administration portal */
/* the sheet of the tools each portal loads, and the sets it is made of: the user portal's tools are ADP's set and the
   GitHub set (etalii.adp spec 112) */
const toolSets = {
  'tools/adp': [
    'src/tools/adp-users',
    'src/tools/libraries',
    'src/tools/languages',
    'src/tools/external/github',
    'src/tools/external',
  ],
  'admin/tools': ['src/tools/adp-admin'],
};

/* What the pages are built from beside their sources is written again first: the TypeScript of the storage contract
   and the example data (npm run generate). Neither is in the repository, so what an earlier state of the sources left
   of them may not fit these sources any more, and a page built on that stops while it loads. */
steps(process.cwd()).npm(['run', 'generate']);

const refused = await checkBoundary();
if (refused.length) {
  console.error(refused.join('\n'));
  process.exit(1);
}

/* what earlier builds wrote where nothing is written now goes, so a clone tidies itself: the program in dist-workspace/,
   and the pages in dist/ itself before they had dist/pages/ */
await rm('dist-workspace', { recursive: true, force: true });
for (const entry of existsSync(buildRoot) ? await readdir(buildRoot) : []) {
  if (!['pages', 'workspace', 'tools'].includes(entry)) {
    await rm(`${buildRoot}/${entry}`, { recursive: true, force: true });
  }
}
await rm(out, { recursive: true, force: true });
/* the storage (src/core/storage/), what is behind it (src/core/service/) and the tools (src/tools/, with the declarations whose
   schemas and relations no page reads) are not under src/core/client/ and have nothing a page loads as a file: they are
   built into the scripts, and the style sheets of the tools are written as one below */
await cp(src, out, {
  recursive: true,
  filter: file => !/\.tsx?$/.test(file) && file.replaceAll('\\', '/') !== `${src}/${frame}`,
});
const text = file => readText(`${src}/${file}`);
/* A page with what it includes: a line `<!-- include: file -->` is the text of that file under src/core/client/, so what two pages
   show alike is written once (the shell of the IDE page and the administration portal, spec 101). */
const INCLUDE = /^<!-- include: (\S+) -->\r?\n/gm;
const included = new Set();
const whole = async file => {
  const page = await text(file);
  const parts = {};
  for (const [, name] of page.matchAll(INCLUDE)) {
    parts[name] = await text(name);
    included.add(name);
  }
  return page.replace(INCLUDE, (_line, name) => parts[name]);
};
for (const [page, root] of Object.entries(roots)) {
  await writeText(`${out}/${page}`, framed(await text(frame), await whole(page), root));
}
/* what is included is in the pages, and is no file a page loads */
for (const file of included) {
  await rm(`${out}/${file}`);
}
const themedColors = themed(await text(colors));
await writeText(`${out}/${colors}`, themedColors);
/* and at the address they had before, which the documentation of plicea.net loads them from */
await mkdir(`${out}/common/css`, { recursive: true });
await writeText(`${out}/common/css/tokens.css`, themedColors);
/* what each tool draws is styled in its own client/ folder (view.css); a page loads them as one sheet of each
   set, folder by folder. The user portal's tools bring theirs with their packages (scripts/tool-index.mjs,
   src/core/loader/client/page-packages.ts), which a page puts where this sheet is, so that a tool taken out of the packages
   leaves nothing behind: its sheet is written without them. */
const sheet = 'view.css';
const packagedSets = new Set(LOADABLE);
for (const [served, sets] of Object.entries(toolSets)) {
  const styled = (
    await Promise.all(
      sets
        .filter(set => !packagedSets.has(set) && existsSync(set))
        .map(async set =>
          (await readdir(set, { recursive: true }))
            .map(file => `${set}/${file.replaceAll('\\', '/')}`)
            .filter(file => file.endsWith('/client/' + sheet))
            .sort(textOrder),
        ),
    )
  ).flat();
  await mkdir(`${out}/${served}`, { recursive: true });
  await writeText(
    `${out}/${served}/tools-views.css`,
    (await Promise.all(styled.map(file => readText(file)))).join('\n'),
  );
}

/* The pages of their own that tools serve (ToolPages, src/core/client/contract/statement.ts), each from the client/pages.ts of
   its tool, under tools/pages/<tool>/: what a tool shows in a frame, as the visualization of a causal loop diagram
   shows its flow page. A page of a tool is written as its pages.ts makes it when the pages are built, so it cannot be
   out of step with what it is made from, and the program serves it as the one kind of page another page may frame
   (src/service/http.ts, FRAMED). */
const PAGES_OF_TOOLS = 'tools/pages';
for (const set of [...new Set(Object.values(toolSets).flat())]) {
  /* a set whose folder is not there has no tools: git keeps no empty folder, so the last tool of a set takes the
     folder with it */
  if (!existsSync(set)) {
    continue;
  }
  for (const folder of (await readdir(set, { withFileTypes: true })).filter(entry => entry.isDirectory())) {
    const version = versionOf(`${set}/${folder.name}`);
    const made = `${set}/${folder.name}/${version}/client/pages.ts`;
    if (!version || !existsSync(made)) {
      continue;
    }
    const bundled = await build({
      entryPoints: [made],
      bundle: true,
      write: false,
      format: 'esm',
      platform: 'node',
      logLevel: 'warning',
    });
    const module = await import(
      `data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString('base64')}`
    );
    await mkdir(`${out}/${PAGES_OF_TOOLS}/${folder.name}`, { recursive: true });
    for (const [name, body] of Object.entries(module.pages)) {
      await writeText(`${out}/${PAGES_OF_TOOLS}/${folder.name}/${name}`, body);
    }
  }
}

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
  /* what Plicea lends the code of the packages it loads, made of the tools' folders (tools.mjs) */
  plugins: [toolSources()],
};
/* The commit the pages are built from (etalii.adp spec 105, research R9): a workflow names it, else git does; a working
   tree that differs from it names none, since what the pages show would not be that commit, and the online version on a
   clone then refuses to start (FR-028). */
const git = (...args) => runProgram('git', args, { encoding: 'utf8' });
const clean = git('status', '--porcelain').stdout === '';
const commit = clean ? (nonEmpty(process.env.GITHUB_SHA) ?? git('rev-parse', 'HEAD').stdout.trim()) : '';
const published = /^[0-9a-f]{40}$/.test(commit) ? { PLICEA_COMMIT: JSON.stringify(commit) } : {};
/* The published online version (PLICEA_PUBLISH=1, spec 105 T027, FR-002, FR-028): the online version on a clone of the commit it
   is built from is what every page starts on, through the relay PLICEA_RELAY names (the deployed one where it names
   none); the backends that start from the examples bundled in the page are left out, and so are the examples. A
   published build that knows no commit is refused: the online version would not know what to clone. */
const publish = process.env.PLICEA_PUBLISH === '1';
const RELAY = nonEmpty(process.env.PLICEA_RELAY) ?? 'https://plicea-git.notion-adp.workers.dev';
if (publish && !published.PLICEA_COMMIT) {
  console.error(
    'A published build needs the commit it is built from: build from a clean checkout, or name it in GITHUB_SHA.',
  );
  process.exit(1);
}
/* The version (src/core/service/version.ts): what the workflow worked out from the tag (PLICEA_VERSION, outputs.yml), else
   what git describe says of the last tag, as 0.1.3-preview.2-4-g1a2b3c4 and -dirty where the working tree differs, else
   the desktop app's version as a build between releases */
const described = git('describe', '--tags', '--match', 'v[0-9]*', '--dirty');
const version =
  nonEmpty(process.env.PLICEA_VERSION) ??
  nonEmpty(described.status === 0 ? described.stdout.trim().replace(/^v/, '') : undefined) ??
  `${JSON.parse(await readFile('src/desktop/package.json', 'utf8')).version}-dev`;
console.log(`Plicea ${version}`);
/* the day the pages are built from: the day of their commit, so that two builds of one commit say the same, else today */
const day = git('log', '-1', '--format=%cs');
const built = (day.status === 0 && day.stdout.trim()) || new Date().toISOString().slice(0, 10);
const versioned = { PLICEA_VERSION: JSON.stringify(version), PLICEA_BUILT: JSON.stringify(built) };
const defined = {
  ...versioned,
  ...published,
  PLICEA_PUBLISH: String(publish),
  ...(publish ? { PLICEA_RELAY: JSON.stringify(RELAY) } : {}),
};

/* what a service a test starts beside the pages says of its version, which is theirs (test/e2e/service.mjs) */
await mkdir(out, { recursive: true });
await writeText(`${out}/VERSION`, `${version}\n`);

/* boot runs in the head of every page, before the first paint, so it is a script of its own that waits for nothing */
const boot = await build({ ...shared, entryPoints: [`${src}/portal/boot.ts`], format: 'iife' });
/* The pages are modules that share what they have in common as chunks, so a browser loads the storage once for all of
   them and the start page, which needs none of it, loads none of it. */
const result = await build({
  ...shared,
  entryPoints: pages.map(e => `${src}/${e}.ts`),
  format: 'esm',
  splitting: true,
  chunkNames: 'portal/chunks/[hash]',
  define: defined,
});

/* The worker of the online version on a clone (etalii.adp spec 105, research R2): the program's own service, with what it asks
   of Node answered by src/core/client/worker/shims/. A page starts it by its address and imports nothing of it. */
const shims = `${src}/worker/shims`;
/* how code that asks Node's modules is made to run in a worker of a browser */
const inWorker = {
  platform: 'browser',
  /* a worker has no document: a package that has code of its own for one is taken as that (micromark's names of characters) */
  conditions: ['worker', 'module'],
  inject: [`${shims}/process.ts`],
  alias: {
    'node:path': `./${shims}/path.ts`,
    'node:fs/promises': `./${shims}/fs-promises.ts`,
    'node:fs': `./${shims}/fs.ts`,
    'node:crypto': `./${shims}/crypto.ts`,
    'node:os': `./${shims}/os.ts`,
    'node:zlib': `./${shims}/zlib.ts`,
    'node:child_process': `./${shims}/child_process.ts`,
    'node:net': `./${shims}/net.ts`,
    'node:http': `./${shims}/http.ts`,
  },
};
const worker = await build({
  ...shared,
  entryPoints: [`${src}/worker/main.ts`],
  format: 'esm',
  ...inWorker,
  define: versioned,
});

/* What the published online version carries of the examples: nothing (FR-002). The backends that start from them are left
   out of its code, but esbuild still writes the chunks they would have loaded: those that no page loads are removed,
   and none that is loaded may hold a module the build wrote of examples/, but the list of its folders. */
if (publish) {
  /* what a page loads, as its code names it: the metafile also names what the left-out code would have loaded */
  const outputs = result.metafile.outputs;
  const reached = new Set();
  const reach = async file => {
    if (reached.has(file) || !outputs[file]) {
      return;
    }
    reached.add(file);
    const code = await readText(file);
    for (const [, named] of code.matchAll(/["'](\.{1,2}\/[^"']+\.js)["']/g)) {
      await reach(posix.join(posix.dirname(file), named));
    }
  };
  /* from the scripts of the pages: esbuild counts a module that is loaded when asked for as an entry point too */
  for (const page of pages) {
    await reach(`${out}/${page}.js`);
  }
  for (const file of Object.keys(outputs)) {
    if (!reached.has(file) && !file.endsWith('.map')) {
      await rm(file);
      await rm(file + '.map', { force: true });
    }
  }
  const carried = [...[...reached].map(file => outputs[file]), ...Object.values(worker.metafile.outputs)]
    .flatMap(output => Object.entries(output.inputs))
    .filter(
      ([file, input]) =>
        input.bytesInOutput > 0 && /service\/example\/gen\/examples\/(?!(folders|window)\.ts$)/.test(file),
    )
    .map(([file]) => file);
  if (carried.length) {
    console.error('The published online version carries the examples:\n  ' + [...new Set(carried)].join('\n  '));
    process.exit(1);
  }
}

/* Modules may not import each other in a circle: a module in a circle can run before a module it reads from, and then
   finds its names empty. That holds for the modules of the experiment; a package answers for its own. */
const imports = Object.fromEntries(
  [boot, result]
    .flatMap(r => Object.entries(r.metafile.inputs))
    /* wherever the packages are: a folder of packages may be a link to one elsewhere */
    .filter(([file]) => !/(^|\/)node_modules\//.test(file))
    .map(([file, input]) => [file, input.imports.map(i => i.path)]),
);
const state = {};
const circle = (file, trail) => {
  if (state[file] === 'done') {
    return null;
  }
  if (state[file] === 'open') {
    return [...trail.slice(trail.indexOf(file)), file];
  }
  state[file] = 'open';
  for (const next of imports[file] ?? []) {
    const found = circle(next, [...trail, file]);
    if (found) {
      return found;
    }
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
const light = ['src/core/storage/local.ts', 'src/core/storage/local/session-kept.ts', 'src/core/storage/text.ts'];
const heavy = Object.keys(result.metafile.outputs[`${out}/splash/splash.js`].inputs)
  .concat(
    result.metafile.outputs[`${out}/splash/splash.js`].imports.flatMap(i =>
      Object.keys(result.metafile.outputs[i.path]?.inputs ?? {}),
    ),
  )
  .filter(f => (f.startsWith('src/core/storage/') || f.startsWith('src/core/service/')) && !light.includes(f));
if (heavy.length) {
  console.error('The start page loads the storage:\n  ' + heavy.join('\n  '));
  process.exit(1);
}

/* The pages that open no project stay light as well (modularity analysis F1): what they load before they ask for more
   holds no tool's folder, no backend and no parser of the forms on disk. The backend a visit uses is loaded when the
   page connects (client/portal/connect.ts), and only the pages that open a project are given the tools (tools-given.ts). The
   icons every page draws are the one tool's they may load: the IDE's symbols (src/tools/ide/ide-symbols/0.0.1/client/ and its
   colors, which the page is handed at startup by given/symbols.ts). */
const loadedFirst = entry => {
  const seen = new Set();
  const walk = file => {
    if (seen.has(file) || !result.metafile.outputs[file]) {
      return;
    }
    seen.add(file);
    for (const i of result.metafile.outputs[file].imports) {
      if (i.kind === 'import-statement') {
        walk(i.path);
      }
    }
  };
  walk(entry);
  return [...seen].flatMap(file => Object.keys(result.metafile.outputs[file].inputs));
};
const TOOL_FOLDER =
  /^src\/tools\/(?:external\/github|[\w-]+)\/[\w-]+\/|^src\/tools\/[\w-]+\/(_client|_service)\/|^src\/tools\/[\w-]+\/tools-/;
for (const page of ['login/login', 'projects/projects', 'wizard/wizard']) {
  const loaded = loadedFirst(`${out}/${page}.js`).filter(
    f =>
      (TOOL_FOLDER.test(f) &&
        !versionless(f).startsWith('src/tools/ide/ide-symbols/client/') &&
        versionless(f) !== 'src/tools/ide/ide-symbols/colors.ts') ||
      (f.startsWith('src/core/service/') && f !== 'src/core/service/backends/names.ts') ||
      f.includes('node_modules/yaml/'),
  );
  if (loaded.length) {
    console.error(
      `The ${page.split('/')[0]} page loads what only a project or the service needs:\n  ` +
        [...new Set(loaded)].join('\n  '),
    );
    process.exit(1);
  }
}

/* The program that serves a real workspace, as one file: node dist/workspace/adp-workspace.mjs. The pages are built
   into it as they were written above, without their source maps, each saying that its storage is the program it came
   from; so a page of the program and a page of the site are the same page, and which storage a visit starts with
   follows from where the page was opened. */
const program = `${buildRoot}/workspace`;
const types = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  /* Pyodide's modules and WebAssembly, which Python in the page loads (library-jupyter's assets) */
  mjs: 'text/javascript; charset=utf-8',
  wasm: 'application/wasm',
  css: 'text/css; charset=utf-8',
  json: 'application/json; charset=utf-8',
  svg: 'image/svg+xml',
  png: 'image/png',
  ico: 'image/x-icon',
  woff2: 'font/woff2',
  txt: 'text/plain; charset=utf-8',
};
/* the program, built with the pages it serves: once without them, for the packages it has code of, and then with them,
   which esbuild reads from a file, since what a plugin hands it is copied again with every piece of it that arrives:
   minutes for pages of this size */
const pagesOf = file => ({
  name: 'adp-pages',
  setup(plugin) {
    plugin.onResolve({ filter: /^adp-pages$/ }, () =>
      file ? { path: file } : { path: 'none', namespace: 'adp-pages' },
    );
    plugin.onLoad({ filter: /.*/, namespace: 'adp-pages' }, () => ({ contents: '{}', loader: 'json' }));
  },
});
const programBuild = {
  entryPoints: ['src/service/adp-workspace.ts'],
  outfile: `${program}/adp-workspace.mjs`,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  resolveExtensions: ['.ts', '.tsx', '.mjs', '.js', '.json'],
  jsx: 'automatic',
  jsxImportSource: 'preact',
  /* what a package asks Node for by require is there in a module as well; the two packages ws can do without are not */
  banner: { js: "import { createRequire } from 'node:module';\nconst require = createRequire(import.meta.url);" },
  external: ['bufferutil', 'utf-8-validate'],
  define: versioned,
  logLevel: 'info',
};
const programAlone = await build({
  ...programBuild,
  write: false,
  metafile: true,
  logLevel: 'warning',
  plugins: [pagesOf(), toolSources()],
});

/* The libraries only some tools draw or check with (etalii.adp spec 117, FR-025, SC-005; spec 120, FR-056): mil-sym-ts,
   libxml2, VexFlow and Bravura are in no code Plicea loads before a tool takes them, only in the packages of
   library-mil-sym, library-xsd and library-vexflow, which a page loads when a tool that needs them shows a document. */
const LIBRARIES_LATER =
  /(^|\/)node_modules\/(libxml2-wasm|@armyc2\.c5isr\.renderer|vexflow|@vexflow-fonts|opentype\.js|jspdf|svg2pdf\.js|html2canvas|canvg|dompurify|spessasynth_core|stb-vorbis|fflate|pdfjs-dist|fabric|gifenc|fast-png|iobuffer|jpeg-js|omggif|three|@dimforge)\//;
const early = [boot.metafile, result.metafile, worker.metafile]
  .flatMap(metafile => Object.values(metafile.outputs))
  .flatMap(output => Object.entries(output.inputs))
  .filter(([file, input]) => input.bytesInOutput > 0 && LIBRARIES_LATER.test(file))
  .map(([file]) => file);
if (early.length) {
  console.error('Plicea loads a library before a tool takes it:\n  ' + [...new Set(early)].join('\n  '));
  process.exit(1);
}

const packagedMetafiles = [];
/* The tools of the user portal as packages, each at the version Plicea comes with, and the index of them (etalii.adp
   spec 116, part I): the program loads its tools from them (src/core/service/workspace/tools/tools-packaged.ts), and they
   are served with the pages, as the online version's worker and any page loads them. */
const PACKAGES = `${out}/tools/packages`;
const { tools: packaged } = await writeToolIndex(process.cwd(), PACKAGES, {
  plicea: version,
  metafiles: packagedMetafiles,
});
console.log(`The tools as packages: ${packaged.length} in ${PACKAGES}`);
/* The worker that checks the files of projects beside the service (src/core/service/workspace/checks/worker/check-worker.ts), beside the
   packages it loads: as one script for a page, which starts it by its address, with Node's modules replaced as the online
   version's worker has them, and as one for the program, which runs its text in a thread. Neither is a module. */
const checksOf = (name, options) =>
  build({
    ...shared,
    entryPoints: ['src/core/service/workspace/checks/worker/check-worker.ts'],
    outbase: undefined,
    outdir: undefined,
    outfile: `${PACKAGES}/${name}`,
    define: versioned,
    ...options,
  });
const checks = [
  await checksOf('checks.js', { ...inWorker, format: 'iife' }),
  await checksOf('checks-program.js', { format: 'cjs', platform: 'node', sourcemap: false }),
];

/* The open-source software Plicea is made of, as the page docs/open-source/ lists it (open-source.mjs): the packages that
   what is delivered has code of, of the pages that are kept, the worker, the program and the packages of its tools */
const lists = await openSource([
  ...new Set([
    ...bundledFolders(
      [boot, result, worker, programAlone, ...checks].map(one => one.metafile),
      existsSync,
    ),
    /* a package is written beside the others before it is moved to its place, so its outputs are all kept */
    ...bundledFolders(packagedMetafiles),
  ]),
]);
const listed = await writeOpenSource(
  out,
  lists,
  version,
  JSON.parse(await readFile('scripts/open-source.vendored.json', 'utf8')),
);
console.log(`Open-source software: ${listed} listed`);

/* The examples as one file the worker starts on (etalii.adp spec 109, contracts/backends.md); the published online version
   carries no example data and gets none. */
const archive = await examplesArchive();
if (!publish) {
  await writeText(`${out}/examples.bin`, archive);
  console.log(`The example archive: ${(archive.length / 1024).toFixed(0)} KB`);
}

/* A page names its scripts and style sheets by addresses that stay the same from version to version, and GitHub Pages
   lets a browser keep any file for ten minutes: a page could start the scripts of the version before, or keep them
   longer where a browser guesses. Each address in a page carries what it was built from, so a new page asks for its own
   scripts, and the chunks they import are named by their content already. */
const stamp = commit?.slice(0, 12) || version;
for (const file of (await readdir(out, { recursive: true, withFileTypes: true })).filter(
  entry => entry.isFile() && entry.name.endsWith('.html'),
)) {
  const at = `${file.parentPath}/${file.name}`;
  const html = await readText(at);
  await writeText(
    at,
    html.replace(
      /\b(src|href)="((?!https?:|\/\/|data:)[^"?#]+\.(?:js|css))"/g,
      (_whole, name, address) => `${name}="${address}?v=${encodeURIComponent(stamp)}"`,
    ),
  );
}
const served = {};
for (const file of (await readdir(out, { recursive: true, withFileTypes: true })).filter(entry => entry.isFile())) {
  const path = `${file.parentPath}/${file.name}`.replaceAll('\\', '/').slice(out.length + 1);
  const ending = path.slice(path.lastIndexOf('.') + 1);
  /* the program has its files on the computer, so what the online version's worker starts on is not served; the worker is,
     since a guest's page of a shared view keeps what it is shown in one that starts on nothing */
  if (ending === 'map' || path === 'examples.bin') {
    continue;
  }
  let body = await readFile(`${out}/${path}`);
  if (ending === 'html' && !path.startsWith(`${PAGES_OF_TOOLS}/`)) {
    body = Buffer.from(workspacePage(body.toString('utf8'), path.startsWith('admin/') ? 'admin' : 'workspace'));
  }
  served[path] = { type: types[ending] ?? 'application/octet-stream', body: body.toString('base64') };
}
/* the program has the example archive inside it, for the examples its New Project wizard offers a copy of; it serves
   it to nobody (src/service/adp-workspace.ts) */
served['examples.bin'] = { type: 'application/octet-stream', body: Buffer.from(archive).toString('base64') };
await rm(program, { recursive: true, force: true });
await mkdir(program, { recursive: true });
const servedFile = resolve(program, 'pages.json');
await writeText(servedFile, JSON.stringify(served));
await build({ ...programBuild, plugins: [pagesOf(servedFile), toolSources()] });
await rm(servedFile);

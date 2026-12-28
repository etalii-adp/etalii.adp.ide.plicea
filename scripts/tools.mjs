/* Finds the tools of every set in their folders, and gives what is made of them while a bundle is made: node
   scripts/tools.mjs (etalii.adp spec 110, FR-020 to FR-022; Peter, 2026-12-15). A set is a folder of src/tools/ whose
   folders are tools: ADP's set, src/tools/adp-users/, which takes in the libraries its tools share, src/tools/libraries/,
   the tools of formats from outside ADP, src/tools/external/, and the GitHub set within it, src/tools/external/github/
   (etalii.adp spec 112), the administration portal's, src/tools/adp-admin/, and the base, src/tools/base/ with src/tools/ide/. A
   tool is added by adding its folder and removed by removing it; no other file names it, and nothing is written into a
   tool's folder, nor anywhere else: no file of src/tools/ is generated (checks.mjs refuses one). A folder of a set
   whose name starts with _ is never a tool. Code several tools share is a tool of its own, without a kind, which they
   need as any other (library-geo, library-graph-query).

   What a tool offers is what its statements say, typed so that the type check proves them:

   src/tools/<set>/<tool>/tool.ts            what both sides read (src/core/platform/kind.ts, ToolShared): its kind, where it
                                             stands, what it depends on. Every tool has it. What a new one starts with,
                                             what it brings to the New Project wizard and its form on disk are in its
                                             disk/ folder (scripts/tool-needs.mjs, DISK_PARTS).
   src/tools/<set>/<tool>/client/client.ts   what the pages read (src/core/client/contract/statement.ts, ToolClient)
   src/tools/<set>/<tool>/service/service.ts what the service reads (src/core/platform/service/statement.ts, ToolService)

   Three files are taken by their being there: client/reads.ts, what keeps it from reading a document, disk/html.ts, the
   reader of its folder that reads with a parser for Node, and service/serve.ts, how a tool answers a service of the
   storage contract, which runs in the program and the worker alone (etalii.adp spec 113).

   The program, the online version's worker and the pages load every tool from its package (src/core/loader/packaged.ts,
   page-packages.ts), which tool-package.mjs makes of the tool's folder. What a bundle needs of the tools besides is made
   while it is bundled, by the plugin toolSources, never written into a file:

   plicea:tools              the tools of every set as the unit tests and the programs they build take them: each
                             tool's service side as its package holds it (tool-package.mjs, sideEntry), made from its
                             folder, which src/core/loader/packaged.ts makes the sets of (sourcedSet), as it makes them of the
                             packages
   plicea:test-tools         the same of the tools of the tests (test/support/tools/README.md)
   plicea:page-tools         what a page says of the tools of each set before it loads them, from their folders, as the
                             unit tests take them (src/core/loader/client/page-tools.ts, PageTool)
   plicea:lent/<side>        what Plicea lends the code of a package it loads (tool-modules.mjs): client, service,
                             service-later and serve

   src/core/loader/sources.d.ts declares them. node scripts/tools.mjs checks the folders of every set as the plugin reads
   them, and takes away what an earlier tools.mjs wrote into src/tools/, which a checkout that is not new still holds. */
import { existsSync, readdirSync, rmdirSync, rmSync } from 'node:fs';
import { join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readTextNow } from './files.mjs';
import { laterText, lendingText, lentModules } from './tool-modules.mjs';
import { packageTexts } from './package-texts.mjs';
import { folderTexts } from './folder-texts.mjs';
import { pliceaSources } from './plicea-sources.mjs';
import { sideEntry } from './tool-package.mjs';
import { diskPartsOf, needsIn, statementOf, versionOf } from './tool-needs.mjs';
import { textOrder } from './order.mjs';

/* the sets, each with the folders of its tools, and what a page calls its source of them (src/core/loader/
   client/page-tools.ts) */
export const SETS = [
  /* the tools that can be taken away: the code of their views is loaded when a page first needs it (etalii.adp spec 116,
     part I) */
  {
    at: 'src/tools/adp-users',
    of: [
      'src/tools/adp-users',
      'src/tools/libraries',
      'src/tools/languages',
      'src/tools/external/github',
      'src/tools/external',
    ],
    page: 'USER',
  },
  /* the administration portal's and the base's tools come with Plicea at its version, and are never taken away */
  { at: 'src/tools/adp-admin', of: ['src/tools/adp-admin'], page: 'ADMIN' },
  /* the tools other tools are made of, which every portal is given and none can place in the hierarchy (etalii.adp
     spec 113): git storage, collaboration and the IDE's own */
  { at: 'src/tools/base', of: ['src/tools/base', 'src/tools/ide'], page: 'BASE' },
];
/* the tools of the tests (test/support/tools/README.md), which no entry point of Plicea gives */
export const TEST_SET = { at: 'test/support/tools', of: ['test/support/tools'] };
/* the folders of each side, which are no tool where a folder of a set has them */
const SIDES = new Set(['client', 'service']);
/* the first line of every file an earlier tools.mjs wrote */
const HEADER =
  "/* Written by tools.mjs from the statements of the tools: never edit it, add or remove a tool's folder. */";

/* what a tool's service/service.ts takes from the files of its collaborate and inside capabilities, as form */
const capabilitiesOf = text => ({
  collaborates: /\bcollaborate\b/.test(/export const tool = \{([^}]*)\}/.exec(text)?.[1] ?? ''),
  collaborateFile: /import \{ form as collaborate \} from '\.\/collaborate\/collaborate';/.test(text),
  holds: /\binside\b/.test(/export const tool = \{([^}]*)\}/.exec(text)?.[1] ?? ''),
  insideFile: /import \{ form as inside \} from '\.\/inside\/inside';/.test(text),
});
/* the members of a tool's client (src/core/client/contract/statement.ts) that every page reads of every tool at once */
/* what a tool's client says that every page needs before it asks for any kind, each from a file of its own beside its
   client.ts, so that a page that loads the tool's views when first needed takes in that file alone (etalii.adp spec 116,
   part I): the language its files are highlighted as, and what a link says of itself */
const SAID_FIRST = { language: 'client/language', linked: 'client/properties' };
const saysOf = members => Object.keys(SAID_FIRST).filter(name => new RegExp(`\\b${name}\\b`).test(members));
const read = path => (existsSync(path) ? readTextNow(path) : undefined);
/* The name and the type of a tool's kind as its tool.ts writes them, so that what a page takes of the tools while it is
   bundled (plicea:page-tools) names a kind without importing its tool.ts. */
function namedIn(text, where) {
  const block = /^export const kind = \{([\s\S]*?)^\}/m.exec(text ?? '')?.[1];
  if (block === undefined) {
    return undefined;
  }
  const name = /^ {2}name: '([^']+)'/m.exec(block)?.[1];
  const called = /^ {2}called: '([^']+)'/m.exec(block)?.[1];
  if (!name || !called) {
    throw new Error(`${where}: its kind writes its name and called on lines of their own, as text`);
  }
  return { name, called };
}
const has = (root, path) => existsSync(join(root, path)) || existsSync(join(root, path.replace(/\.ts$/, '.tsx')));

/* every tool of a set's folders: its folder and the folder of its set; a folder without its tool.ts is refused */
function tools(root, set) {
  const found = [];
  const seen = new Map();
  for (const of of set.of) {
    for (const folder of existsSync(join(root, of))
      ? readdirSync(join(root, of), { withFileTypes: true })
          .filter(one => one.isDirectory() && !SIDES.has(one.name) && !one.name.startsWith('_'))
          /* a folder that is itself a folder of the set holds tools, and is none (src/tools/external/github/) */
          .filter(one => !set.of.includes(`${of}/${one.name}`))
          .map(one => one.name)
          .sort(textOrder)
      : []) {
      if (seen.has(folder)) {
        throw new Error(`${seen.get(folder)} and ${of} both have a tool ${folder}`);
      }
      seen.set(folder, of);
      /* everything of a tool is in the folder of its version (tool-needs.mjs, versionOf) */
      const version = versionOf(join(root, of, folder));
      if (!version) {
        throw new Error(
          `${of}/${folder} has no folder of a version with a tool.ts, as ${of}/${folder}/0.0.1/tool.ts: a tool's folder says what it is there (src/core/platform/kind.ts)`,
        );
      }
      const at = `${of}/${folder}/${version}`;
      found.push({
        folder,
        of,
        version,
        at,
        id: folder.replace(/[^a-z0-9]/gi, '_'),
        client: has(root, `${at}/client/client.ts`),
        /* a tool whose client says what every page needs before it asks for any kind: the language its files are
           highlighted as, or what a link says of itself */
        says: saysOf(
          /export const tool = \{([^}]*)\}/.exec(read(join(root, `${at}/client/client.ts`)) ?? '')?.[1] ?? '',
        ).map(name => {
          const file = SAID_FIRST[name];
          if (!new RegExp(`^export const ${name}\\b`, 'm').test(read(join(root, `${at}/${file}.ts`)) ?? '')) {
            throw new Error(`${at}/client/client.ts says ${name}, which its ${file}.ts does not export`);
          }
          return name;
        }),
        /* whether it adds ways to the kinds of other tools beside a kind of its own */
        adds: /export const tool = \{[^}]*\badds\b/.test(read(join(root, `${at}/client/client.ts`)) ?? ''),
        service: has(root, `${at}/service/service.ts`),
        /* how its documents are shared and hold items of their own, where its service/service.ts takes them from the
           files of those capabilities, which a page then imports without the rest of the service */
        ...capabilitiesOf(read(join(root, `${at}/service/service.ts`)) ?? ''),
        /* a tool without a kind says none in its tool.ts (etalii.adp spec 113, FR-007) */
        kind: /^export const kind\b/m.test(read(join(root, `${at}/tool.ts`)) ?? ''),
        named: namedIn(read(join(root, `${at}/tool.ts`)), `${at}/tool.ts`),
        /* what its disk/ folder adds to what its tool.ts says (tool-needs.mjs, DISK_PARTS) */
        disk: diskPartsOf(join(root, at)),
        document: has(root, `${at}/document.ts`),
        reads: has(root, `${at}/client/reads.ts`),
        /* the tool that reads a file that names no kind, whose form a page needs before it knows what a file is */
        unnamed: diskPartsOf(join(root, at)).some(([part]) => part === 'unnamed'),
        reader: has(root, `${at}/disk/html.ts`),
        serve: has(root, `${at}/service/serve.ts`),
        part: has(root, `${at}/client/part.ts`),
        /* the schema of the settings its .adp keeps, as JSON */
        settings: read(join(root, `${at}/settings-schema.json`)),
      });
    }
  }
  return found;
}

/* the tools of these sets, each once: a tool is named by its folder in every set (a needs names it so, etalii.adp spec
   113, research R3), so no two sets have a tool of the same name */
export function toolsOf(root, sets) {
  const where = new Map();
  return sets.flatMap(set =>
    tools(root, set).map(one => {
      if (where.has(one.folder) && where.get(one.folder) !== set.at) {
        throw new Error(`${where.get(one.folder)} and ${one.of} both have a tool ${one.folder}`);
      }
      where.set(one.folder, set.at);
      return { ...one, set: set.at, path: join(root, one.at) };
    }),
  );
}

/* What the tools of these sets lack of the tools they cannot run without (Peter, 2026-12-18): each need that is not
   optional and names a tool none of the sets has a folder of, in words. A tool whose folder was taken away leaves the
   tools that are made of it with an import nothing answers, so this is said before anything is built. */
export function needsMissing(root, sets = SETS) {
  const all = toolsOf(root, sets);
  const there = new Set(all.map(one => one.folder));
  return all.flatMap(one =>
    needsIn(statementOf(one.path))
      .filter(need => !need.optional && !there.has(need.tool))
      .map(need => `${one.folder} needs ${need.tool} ${need.range}, and there is no ${need.tool}.`),
  );
}

/* a path as an import of a module made here names it: absolute, with forward slashes, which esbuild reads on every
   system */
const named = path => JSON.stringify(path.split(sep).join('/'));
/* the set a tool's folder is in, as its folder below src/tools/ (src/core/loader/packaged.ts) */
const setOf = one => one.of.replace(/^src\/tools\//, '');

const PACKAGING = named(fileURLToPath(new URL('tool-package.mjs', import.meta.url)));
/* the tools of these sets as the unit tests take them (src/core/loader/packaged.ts, SourceTool) */
function sourcesText(root, sets) {
  const lines = [];
  const all = toolsOf(root, sets).map((one, at) => {
    lines.push(`import * as side_${at} from ${named(`plicea-side:${one.path}`)};`);
    if (one.serve) {
      lines.push(`import { serve as serve_${at} } from ${named(join(one.path, 'service', 'serve'))};`);
    }
    if (one.settings) {
      lines.push(`import schema_${at} from ${named(join(one.path, 'settings-schema.json'))};`);
    }
    return [
      `tool: ${JSON.stringify(one.folder)}`,
      `set: ${JSON.stringify(setOf(one))}`,
      `side: side_${at}`,
      ...(one.serve ? [`serve: serve_${at}`] : []),
      /* its work beside the service, made of its folder when a test first asks for it (tool-package.mjs) */
      ...(existsSync(join(one.path, 'worker', 'worker.ts'))
        ? [`work: async () => (await import(${PACKAGING})).workOf(${named(one.path)})`]
        : []),
      ...(one.settings ? [`settingsSchema: schema_${at}`] : []),
    ];
  });
  /* the schema the settings schemas of the tools of every set are made of, beside the sets in src/tools/ */
  const shared = join(root, 'src', 'tools', 'tools-settings-common-schema.json');
  const common = sets.some(set => set.of.some(of => of.startsWith('src/tools/'))) && existsSync(shared) ? [shared] : [];
  lines.push(...common.map((path, at) => `import common_${at} from ${named(path)};`));
  return `${lines.join('\n')}
export const TOOLS = [
${all.map(fields => `  { ${fields.join(', ')} },`).join('\n')}
];
export const COMMON = [${common.map((_, at) => `common_${at}`).join(', ')}];
`;
}

/* What a page says of the tools of each set before it loads them, as the unit tests take them (src/core/loader/
   client/page-tools.ts, PageTool): each part from the file of its tool's folder, loaded when it is first needed. A page takes
   them from their packages (src/core/loader/client/page-packages.ts). */
function pageToolsText(root) {
  const lines = [];
  const lists = SETS.map(set => {
    const sources = toolsOf(root, [set]).filter(one => one.kind || one.client || one.part);
    const at = (one, file) => named(join(one.path, file));
    const capability = (one, name) =>
      (name === 'collaborate' ? one.collaborateFile : one.insideFile)
        ? `(await import(${at(one, `service/${name}/${name}`)})).form`
        : `(await import(${at(one, 'service/service')})).tool.${name}`;
    const entries = sources.map(one => {
      const id = `${set.page}_${one.id}`;
      if (one.says.includes('language')) {
        lines.push(`import { language as language_${id} } from ${at(one, 'client/language')};`);
      }
      return [
        `tool: ${JSON.stringify(one.folder)}`,
        ...(one.kind ? [`kind: ${JSON.stringify(one.named)}`] : []),
        ...(one.unnamed ? ['unnamed: true'] : []),
        ...(one.says.includes('language') ? [`language: language_${id}`] : []),
        ...(one.kind && one.adds ? ['adds: true'] : []),
        ...(one.client ? [`client: async () => (await import(${at(one, 'client/client')})).tool`] : []),
        ...(one.disk.some(([part]) => part === 'form')
          ? [`form: async () => (await import(${at(one, 'disk/disk')})).form`]
          : []),
        ...(one.reads ? [`reads: async () => (await import(${at(one, 'client/reads')})).reads`] : []),
        ...(one.collaborates ? [`collaborate: async () => ${capability(one, 'collaborate')}`] : []),
        ...(one.holds ? [`inside: async () => ${capability(one, 'inside')}`] : []),
        ...(one.says.includes('linked')
          ? [`linked: async () => (await import(${at(one, 'client/properties')})).linked`]
          : []),
        ...(one.part ? [`part: async () => (await import(${at(one, 'client/part')})).part`] : []),
      ];
    });
    return `export const ${set.page} = [
${entries.map(fields => `  { ${fields.join(', ')} },`).join('\n')}
];`;
  });
  return `${lines.join('\n')}\n${lists.join('\n')}\n`;
}

/* what Plicea lends, by each side, from the modules the tools take (tool-modules.mjs), once for each root */
const lending = new Map();
const lentOf = root => {
  if (!lending.has(root)) {
    lending.set(root, lentModules(root));
  }
  return lending.get(root);
};

/* A file a tool imports as bytes (`with { type: 'bytes' }`), read from where it is when the bundle runs instead of
   carried in it: for the bundles of the unit tests, which run in this folder and each hold the whole of Plicea, so
   that a large file, as the WebAssembly build of a language service, is not written into every one of them. */
export function bytesFromDisk() {
  return {
    name: 'plicea-bytes-from-disk',
    setup(build) {
      build.onLoad({ filter: /\.wasm$/, namespace: 'file' }, args =>
        args.with?.type === 'bytes'
          ? {
              contents: `import { readFileSync } from 'node:fs';\nexport default new Uint8Array(readFileSync(${JSON.stringify(args.path)}));\n`,
              loader: 'js',
            }
          : undefined,
      );
    },
  };
}

/* The modules made of the tools' folders while a bundle is made (see above): an esbuild plugin. */
export function toolSources(root = process.cwd()) {
  const made = {
    'plicea:tools': () => ({ contents: sourcesText(root, SETS), resolveDir: root, loader: 'js' }),
    'plicea:test-tools': () => ({ contents: sourcesText(root, [TEST_SET]), resolveDir: root, loader: 'js' }),
    'plicea:page-tools': () => ({ contents: pageToolsText(root), resolveDir: root, loader: 'js' }),
    'plicea:lent/client': () => ({
      contents: lendingText('client', lentOf(root).client, root),
      resolveDir: join(root, 'src', 'core', 'loader', 'client'),
      loader: 'ts',
    }),
    'plicea:lent/service': () => ({
      contents: lendingText('service', lentOf(root).service, root),
      resolveDir: join(root, 'src', 'core', 'loader', 'service'),
      loader: 'ts',
    }),
    'plicea:lent/service-later': () => ({
      contents: laterText(lentOf(root).service, root),
      resolveDir: join(root, 'src', 'core', 'loader', 'service'),
      loader: 'ts',
    }),
    'plicea:lent/serve': () => ({
      contents: lendingText('service', lentOf(root).serve, root),
      resolveDir: join(root, 'src', 'core', 'loader', 'service'),
      loader: 'ts',
    }),
  };
  return {
    name: 'tool-sources',
    setup(on) {
      /* the texts of a package that the worker of a tool holds, read where the program of a test runs */
      packageTexts({ root, later: true }).setup(on);
      folderTexts({ later: true }).setup(on);
      /* what the Tool builder's worker holds of Plicea, read then as well */
      pliceaSources({ root, later: true }).setup(on);
      on.onResolve({ filter: /^plicea:/ }, args => {
        if (!(args.path in made)) {
          throw new Error(`${args.importer} imports ${args.path}, which tools.mjs does not make`);
        }
        return { path: args.path, namespace: 'plicea-tools' };
      });
      on.onLoad({ filter: /.*/, namespace: 'plicea-tools' }, args => made[args.path]());
      /* a tool's service side, as its package holds it */
      on.onResolve({ filter: /^plicea-side:/ }, args => ({
        path: args.path.slice('plicea-side:'.length),
        namespace: 'plicea-side',
      }));
      on.onLoad({ filter: /.*/, namespace: 'plicea-side' }, args => ({
        contents: sideEntry(args.path, 'service', root).join('\n'),
        resolveDir: args.path,
        loader: 'ts',
      }));
    },
  };
}

/* the files an earlier tools.mjs wrote into the folders of the sets and of src/tools/ (*.generated.ts), and the folders
   that hold nothing else */
function formerlyWritten(root) {
  const folders = [...SETS, TEST_SET].flatMap(set =>
    set.of.flatMap(of => [of, `${of}/_client`, `${of}/_service`, `${of}/client`, `${of}/service`]),
  );
  folders.push('src/tools/_client', 'src/tools/_service');
  const files = folders.flatMap(folder =>
    existsSync(join(root, folder))
      ? readdirSync(join(root, folder), { withFileTypes: true })
          .filter(one => one.isFile() && /\.generated\.tsx?$/.test(one.name))
          .filter(one => read(join(root, folder, one.name))?.startsWith(HEADER.slice(0, 30)))
          .map(one => join(root, folder, one.name))
      : [],
  );
  /* a set's own folder is never taken away, however empty: the build reads every set by its folder, and a set whose
     last tool was taken away is a set without tools (Peter, 2026-12-20) */
  const sets = new Set([...SETS, TEST_SET].flatMap(set => set.of));
  return { files, folders: folders.filter(folder => !sets.has(folder)).map(folder => join(root, folder)) };
}

if (process.argv[1]?.endsWith('tools.mjs')) {
  const root = process.cwd();
  /* reading every set's folders is what checks them */
  toolsOf(root, [...SETS, TEST_SET]);
  /* said before anything is built, and stops nothing: what cannot be built says so itself */
  for (const words of needsMissing(root, [...SETS, TEST_SET])) {
    console.error(`error: ${words}`);
  }
  const { files, folders } = formerlyWritten(root);
  for (const file of files) {
    rmSync(file);
  }
  /* the deepest first, so that a set's _client/ is gone before the set is looked at */
  for (const folder of [...folders].reverse()) {
    if (existsSync(folder) && !readdirSync(folder).length) {
      rmdirSync(folder);
    }
  }
}

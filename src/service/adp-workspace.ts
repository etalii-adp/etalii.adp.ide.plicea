/* The program as it is started: node adp-workspace.mjs. The pages it serves are built into it (build.mjs). */
import { packagedTools } from '../core/service/workspace/tools/tools-packaged';
import { PACKAGE_INDEX, PACKAGES, PAGE_INDEX, takenFrom, type PackageIndex } from '../core/loader/packaged';
import { join, resolve } from 'node:path';
import { existsSync, readBytesNow } from '../core/files';
import { log } from '../core/log';
import '../core/service/workspace/git-host';
import pages from 'adp-pages';
import { closesOn } from './stopping';
import { startLogging } from './logging';
import { examplesInArchive, useExamples } from '../core/service/workspace/examples';
import { start } from './main';
import { VERSION } from '../core/service/version';
import { present } from '../core/platform/present';

/* node adp-workspace.mjs --version says the version and starts nothing */
if (process.argv.includes('--version')) {
  process.stdout.write(`Plicea ${VERSION}\n`);
  process.exit(0);
}

startLogging();

/* --tools <folder>: the folder the installed desktop app keeps the tools in that can be taken out of it, one folder a
   package as the build makes them (src/desktop/after-pack.mjs). The program takes those tools from there and not from
   what it carries, and a tool whose folder was removed does not run (Peter, 2026-12-21). */
const TOOLS_ARGUMENT = '--tools';
const given = process.argv.slice(2);
const toolsAt = given.indexOf(TOOLS_ARGUMENT);
const toolsFolder =
  toolsAt >= 0 && given[toolsAt + 1] ? resolve(present(given[toolsAt + 1], 'given[toolsAt + 1]')) : undefined;
if (toolsAt >= 0) {
  given.splice(toolsAt, 2);
}
/* --tools-from <clone>: the clone whose src/tools that folder is built from (npm run application), which Reload of
   Settings > Tools builds it from again (tool-loading.ts) */
const FROM_ARGUMENT = '--tools-from';
const fromAt = given.indexOf(FROM_ARGUMENT);
const toolsFrom =
  fromAt >= 0 && given[fromAt + 1] ? resolve(present(given[fromAt + 1], 'given[fromAt + 1]')) : undefined;
if (fromAt >= 0) {
  given.splice(fromAt, 2);
}

const built = new Map(Object.entries(pages));

/* A module of the packages, run: the program started as one executable (service-exe.mjs) imports no module of its own
   but Node's, so a package is run as the body of a function. The build makes each one a module that imports nothing,
   since Plicea lends it what it takes, and that ends in its exports (scripts/tool-package.mjs, tool-index.mjs). The
   body is that of an async function, so a package that waits at its top, as one that compiles WebAssembly does
   (library-xsd), is run as a module would be. */
const waits = async (): Promise<void> => {
  await Promise.resolve();
};
const AsyncFunction = waits.constructor as new (body: string) => () => Promise<unknown>;
const NAMED_EXPORTS = /\nexport\s*\{([^}]*)\};?\s*$/;
const DEFAULT_EXPORT = /^export default /;
function moduleOf(code: string, path: string): unknown {
  const named = NAMED_EXPORTS.exec(code);
  if (named) {
    const exported = present(named[1], 'named[1]')
      .split(',')
      .map(one => one.trim())
      .filter(Boolean)
      .map(one => {
        const [local, as = local] = one.split(/(?<!\s)\s+as\s+/);
        return `${JSON.stringify(as)}: ${local}`;
      });
    // oxlint-disable-next-line no-new-func -- the code is a package the build made, carried inside the program
    return new AsyncFunction(`"use strict";\n${code.slice(0, named.index)}\nreturn { ${exported.join(', ')} };`)();
  }
  if (code.startsWith('export default ')) {
    /* an index of the packages: tool-index.mjs writes what it exports as JSON */
    return { default: JSON.parse(code.replace(DEFAULT_EXPORT, '').replace(/;\s*$/, '')) as unknown };
  }
  throw new Error(`${PACKAGES}/${path} is no module the program can run`);
}
/* the types of the files a package holds, where the program carries no copy of one to say it */
const TYPES: Readonly<Record<string, string>> = {
  js: 'text/javascript; charset=utf-8',
  mjs: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8',
  json: 'application/json; charset=utf-8',
  wasm: 'application/wasm',
};
/* A file of the packages, by its path from the folder of the start page: from the folder of the tools where its tool
   is one that can be taken out and the program was given that folder, else as the program carries it. A tool that was
   taken out has no files; one whose file went while the program runs, as when Reload builds the folder again, is
   served as the program carries it. */
let fromFolder: (path: string) => { type: string; body: Buffer } | null | undefined = () => undefined;
if (toolsFolder) {
  const textOf = (path: string): string =>
    Buffer.from(present(built.get(`${PACKAGES}/${path}`), 'built.get(`${PACKAGES}/${path}`)').body, 'base64').toString(
      'utf8',
    );
  const index = (moduleOf(textOf(PACKAGE_INDEX), PACKAGE_INDEX) as { default: PackageIndex }).default;
  const { runs, left } = takenFrom(index, folder => existsSync(join(toolsFolder, folder, 'tool.json')));
  for (const words of left) {
    log.warn('tools', words);
  }
  const removable = new Map(index.tools.filter(one => one.removable).map(one => [one.package, one.tool]));
  /* the index of the packages, of what the pages read of them and of what the catalogue shows, without the tools that
     do not run */
  const kept = <T extends { tool: string }>(tools: readonly T[]) => tools.filter(one => runs.has(one.tool));
  const page = (moduleOf(textOf(PAGE_INDEX), PAGE_INDEX) as { default: { tools: Array<{ tool: string }> } }).default;
  const json = JSON.parse(textOf('index.json')) as { tools: Array<{ tool: string }> };
  const said = (path: string, text: string) =>
    built.set(`${PACKAGES}/${path}`, {
      ...present(built.get(`${PACKAGES}/${path}`), 'built.get(`${PACKAGES}/${path}`)'),
      body: Buffer.from(text).toString('base64'),
    });
  said(PACKAGE_INDEX, `export default ${JSON.stringify({ ...index, tools: kept(index.tools) })};\n`);
  said(PAGE_INDEX, `export default ${JSON.stringify({ ...page, tools: kept(page.tools) })};\n`);
  said('index.json', JSON.stringify({ ...json, tools: kept(json.tools) }, null, 2) + '\n');
  fromFolder = path => {
    if (!path.startsWith(`${PACKAGES}/`)) {
      return undefined;
    }
    const inside = path.slice(PACKAGES.length + 1);
    const folder = inside.slice(0, inside.indexOf('/') + 1);
    const tool = removable.get(folder);
    if (!tool) {
      return undefined;
    }
    if (!runs.has(tool)) {
      return null;
    }
    const file = join(toolsFolder, ...inside.split('/'));
    if (!file.startsWith(join(toolsFolder, folder)) || !existsSync(file)) {
      return undefined;
    }
    const type = built.get(path)?.type ?? TYPES[path.slice(path.lastIndexOf('.') + 1)] ?? 'application/octet-stream';
    return { type, body: readBytesNow(file) };
  };
}
/* a file the program serves or runs, by its path from the folder of the start page */
const fileOf = (path: string): { type: string; body: Buffer } | undefined => {
  const there = fromFolder(path);
  if (there !== undefined) {
    return there ?? undefined;
  }
  const page = built.get(path);
  return page && { type: page.type, body: Buffer.from(page.body, 'base64') };
};
/* the tools of the user portal come from their packages, which the build put beside the pages (tools-packaged.ts) */
const tools = await packagedTools(path => {
  const page = fileOf(`${PACKAGES}/${path}`);
  if (!page) {
    return Promise.reject(new Error(`The program has no ${PACKAGES}/${path}: it was built without its tools`));
  }
  return Promise.resolve(moduleOf(page.body.toString('utf8'), path));
}, 'local');
/* the example archive the build put beside the pages is the New Project wizard's examples, and no page */
const ARCHIVE = 'examples.bin';
const archive = built.get(ARCHIVE);
built.delete(ARCHIVE);
if (archive) {
  useExamples(examplesInArchive(Buffer.from(archive.body, 'base64'), '/plicea/examples'));
}
const started = await start(given, fileOf, text => process.stdout.write(text), {
  tools: { ...tools, ...(toolsFolder ? { own: toolsFolder, ...(toolsFrom ? { from: toolsFrom } : {}) } : {}) },
});
if (!started) {
  process.exit(1);
}
closesOn(process, started.close);

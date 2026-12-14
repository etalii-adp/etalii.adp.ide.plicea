/* What Plicea lends the code of a version of a tool that it loads (src/tools/loaded.ts): every module that the tools of
   ADP import of what is not their own, for each side. tools.mjs writes them as src/tools/_client/tools-modules.generated.ts and
   src/tools/_service/tools-modules.generated.ts, and tool-package.mjs writes each import of such a module in a package as a
   module Plicea lends. A module is named by its path from the root of the repository without its ending
   (src/core/client/common/tool/kit), and a package of npm by its name (preact). */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, posix, relative, sep } from 'node:path';

/* the sets whose tools can be loaded in another version: the user portal's */
export const LOADABLE = ['src/tools/adp-users', 'src/tools/github'];
/* the files of a tool that each side starts from; a tool's folder has them in one of two shapes, before and after its
   files were named for their side */
export const STARTS = {
  client: [
    'tool.ts',
    'kind.ts',
    'disk/kind.ts',
    'disk/starter.ts',
    'disk/wizard.ts',
    'disk/disk.ts',
    'client/tool.ts',
    'client/client.ts',
    'client/reads.ts',
    'service/tool.ts',
    'service/service.ts',
  ],
  service: [
    'tool.ts',
    'kind.ts',
    'disk/kind.ts',
    'disk/starter.ts',
    'disk/wizard.ts',
    'disk/disk.ts',
    'service/tool.ts',
    'service/service.ts',
    'client/reads.ts',
  ],
};

const ENDINGS = ['', '.ts', '.tsx', '/index.ts', '/index.tsx'];
/* a file as an import names it, from the file that imports it; undefined where it is none of the code */
export function resolved(from, named) {
  for (const ending of ENDINGS) {
    const path = join(dirname(from), named + ending);
    if (existsSync(path) && /\.tsx?$/.test(path)) return path;
  }
  return undefined;
}
/* what a file imports that is code, types left out */
export function importsOf(text) {
  const named = [];
  const pattern =
    /(?:^|[\n;])\s*(?:import|export)\s+(?!type\s)(?:[^'";]*?\sfrom\s+)?['"]([^'"]+)['"]|\bimport\(\s*['"]([^'"]+)['"]\s*\)/g;
  for (const match of text.matchAll(pattern)) named.push(match[1] ?? match[2]);
  return named.filter(one => !/\.(css|json)$/.test(one));
}
/* the name a module is lent by: its path from the root without its ending, or a package's name */
export const lentName = (root, path) =>
  relative(root, path)
    .split(sep)
    .join(posix.sep)
    .replace(/(\/index)?\.tsx?$/, '');

/* What a file outside a tool's folder is to a package of the tool (etalii.adp spec 116, part I): the public face of
   another tool of a set whose tools can be loaded in another version, which a package takes from the version of that
   tool that runs (src/tools/loaded.ts, lendFaces), named by the tool; or what Plicea lends. Code several tools share is
   a tool of its own too (library-geo, library-graph-query), so no package carries code that is not its tool's. */
export function reachedAs(root, path) {
  for (const set of LOADABLE) {
    const at = join(root, set) + sep;
    if (!path.startsWith(at)) continue;
    const first = path.slice(at.length).split(sep)[0];
    return first.startsWith('_') ? {} : { tool: first };
  }
  return {};
}
/* the tool whose public face a lent module is, where it is one: src/tools/<set>/<tool>/... of a set whose tools can be
   loaded in another version */
export const faceOwner = name => LOADABLE.map(set => new RegExp(`^${set}/([^_/][^/]*)/`).exec(name)?.[1]).find(Boolean);
/* the public faces a tool's side offers others, as files of its folder: what both sides read, and what that side reads */
export const FACES = { client: ['public', 'client/public'], service: ['public', 'service/public', 'disk/public'] };

/* what the files of a tool that a side starts from import of what is not the tool's own: the paths of its files, the
   names of what Plicea lends, the public faces of other tools, and the names of the packages */
export function outsideOf(root, folder, side) {
  const own = folder + sep;
  const files = [];
  const outside = new Set();
  const faces = new Set();
  const packages = new Set();
  const visit = path => {
    if (files.includes(path)) return;
    files.push(path);
    for (const named of importsOf(readFileSync(path, 'utf8'))) {
      if (!named.startsWith('.')) {
        packages.add(named);
        continue;
      }
      const reached = resolved(path, named);
      if (!reached) continue;
      const as = reachedAs(root, reached);
      if (reached.startsWith(own)) visit(reached);
      else if (as.tool) faces.add(reached);
      else outside.add(reached);
    }
  };
  for (const start of STARTS[side]) if (existsSync(join(folder, start))) visit(join(folder, start));
  return {
    files,
    outside: [...outside].map(path => lentName(root, path)),
    faces: [...faces].map(path => lentName(root, path)),
    packages: [...packages],
  };
}

/* the folders of the tools that can be loaded in another version */
export const loadableTools = root =>
  LOADABLE.flatMap(set =>
    existsSync(join(root, set))
      ? readdirSync(join(root, set), { withFileTypes: true })
          .filter(
            one => one.isDirectory() && !one.name.startsWith('_') && one.name !== 'client' && one.name !== 'service',
          )
          .filter(one => existsSync(join(root, set, one.name, 'tool.ts')))
          .map(one => join(root, set, one.name))
      : [],
  );

/* the modules each side lends, each once, in the order of their names */
export function lentModules(root) {
  /* JSX is written as calls of preact's runtime, which no import names */
  const sides = { client: new Set(['preact/jsx-runtime']), service: new Set() };
  for (const folder of loadableTools(root))
    for (const side of ['client', 'service']) {
      const { outside, packages } = outsideOf(root, folder, side);
      for (const one of [...outside, ...packages]) sides[side].add(one);
    }
  return { client: [...sides.client].sort(), service: [...sides.service].sort() };
}

/* What a page has before any tool is shown, which it lends at once: Preact and the page's own modules. Every other
   module the tools take (the public faces of the tools Plicea comes with, the packages of npm only tools use) a page lends when a
   version's code first takes it (src/tools/loaded.ts, lendFor), so that it carries no code of a tool until it shows one. */
const PAGE_HAS = name => name === 'preact' || name.startsWith('preact/') || name.startsWith('src/core/');

/* the text of the gatherer that lends a side's modules, as written in src/tools/_<side>/ */
/* What the service side lends to a page that loads the service side of packages, as the shared view of a collaboration
   does: every module when a package first takes it (lendFor), so that the page carries none of them before. */
export function laterText(modules) {
  const from = 'src/tools/_service';
  const pathOf = name => {
    const path = name.startsWith('src/') ? posix.relative(from, name) : name;
    return path.startsWith('.') || !name.startsWith('src/') ? path : './' + path;
  };
  return `/* What Plicea lends the service side of a package a page loads (src/tools/loaded.ts, lendFor): the modules of
   tools-modules.generated.ts, each brought when a package first takes it, so that a page that loads them, as the shared
   view of a collaboration does, carries none of them before. */
import type { LentLater } from '${posix.relative(from, 'src/tools/loaded')}';

export const MODULES_LATER = {
${modules.map(name => `  '${name}': () => import('${pathOf(name)}'),`).join('\n')}
} satisfies LentLater;
`;
}

export function lendingText(side, modules) {
  const from = `src/tools/_${side}`;
  const id = at => `m${at}`;
  const pathOf = name => {
    const path = name.startsWith('src/') ? posix.relative(from, name) : name;
    return path.startsWith('.') || !name.startsWith('src/') ? path : './' + path;
  };
  const now = side === 'client' ? modules.filter(PAGE_HAS) : modules;
  const later = side === 'client' ? modules.filter(name => !PAGE_HAS(name)) : [];
  const imported = now.map((name, at) => `import * as ${id(at)} from '${pathOf(name)}';`);
  return `/* What Plicea lends the code of a version of a tool it loads, on the ${side === 'client' ? 'pages' : 'service'}' side (src/tools/loaded.ts): every module the tools
   of ADP import of what is not their own, by the name a package asks for it by (tool-modules.mjs).${
     side === 'client'
       ? `
   MODULES are lent at once; MODULES_LATER, what no page has before a tool needs it, when a version's code first takes
   it (lendFor).`
       : ''
   } */
import type { LentModules${later.length ? ', LentLater' : ''} } from '${posix.relative(from, 'src/tools/loaded')}';
${imported.join('\n')}

export const MODULES = {
${now.map((name, at) => `  '${name}': ${id(at)},`).join('\n')}
} satisfies LentModules;
${
  side === 'client'
    ? `export const MODULES_LATER = {
${later.map(name => `  '${name}': () => import('${pathOf(name)}'),`).join('\n')}
} satisfies LentLater;
/* what each lent module holds, by its name: the declaration a package's code is written against */
export type Lent = typeof MODULES & {
${later.map(name => `  readonly '${name}': typeof import('${pathOf(name)}');`).join('\n')}
};
`
    : `/* what each lent module holds, by its name: the declaration a package's code is written against */
export type Lent = typeof MODULES;
`
}`;
}

/* What Plicea lends the code of a version of a tool that it loads (src/core/loader/loaded.ts): every module that the tools of
   ADP import of what is not their own, for each side. tools.mjs makes them while a bundle is made, as the modules
   plicea:lent/client and plicea:lent/service (src/core/loader/sources.d.ts), and tool-package.mjs writes each import of such a module in a package as a
   module Plicea lends. A module is named by its path from the root of the repository without its ending
   (src/core/client/common/tool/kit), and a package of npm by its name (preact). */
import { existsSync, readdirSync } from 'node:fs';
import { dirname, join, posix, relative, resolve, sep } from 'node:path';
import { readTextNow } from './files.mjs';
import { versioned, versionless, versionOf } from './tool-needs.mjs';
import { textOrder } from './order.mjs';
import { ofTypes, statementsIn } from './statements.mjs';

/* the sets whose tools can be loaded in another version: the user portal's */
/* the sets whose tools can be loaded in another version: the user portal's, with the libraries its tools share and the
   tools of formats from outside ADP; a folder of a set comes before the folder that holds it, so that faceOwner names
   the tool in it and not the folder */
export const LOADABLE = [
  'src/tools/adp-users',
  'src/tools/libraries',
  'src/tools/languages',
  'src/tools/external/github',
  'src/tools/external',
];
/* The sets whose tools the build ships as packages, which the program, the online version's worker and the shared view
   load their service sides from (src/core/loader/packaged.ts): every set. Those of the administration portal and the base are
   loaded at the version Plicea comes with, and a project runs no other version of them (Peter, 2026-12-14). */
export const PACKAGED = [...LOADABLE, 'src/tools/adp-admin', 'src/tools/base', 'src/tools/ide'];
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
    'client/part.ts',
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
    'disk/html.ts',
  ],
  /* the services of the storage contract a tool answers, which the program and the online version's worker run */
  serve: ['service/serve.ts'],
};

const ENDINGS = ['', '.ts', '.tsx', '/index.ts', '/index.tsx'];
/* a file as an import names it, from the file that imports it; undefined where it is none of the code */
export function resolved(from, named) {
  for (const ending of ENDINGS) {
    const path = join(dirname(from), named + ending);
    if (existsSync(path) && /\.tsx?$/.test(path)) {
      return path;
    }
  }
  return undefined;
}
/* what a file imports that is code, types left out, and the texts of its own templates (folder-texts.mjs) */
export function importsOf(text) {
  const named = [
    ...statementsIn(text)
      .filter(one => !ofTypes(one))
      .map(one => one.module),
    ...[...text.matchAll(/\bimport\(\s*['"]([^'"]+)['"]\s*\)/g)].map(match => match[1]),
  ];
  return named.filter(one => !/\.(css|json)$/.test(one) && !one.startsWith('folder-texts:'));
}
/* the name a module is lent by: its path from the root without its ending, or a package's name. A file of a tool is
   named without the folder of its version (tool-needs.mjs, versionless), so that a tool asks for another's public
   face by one name whichever version of that tool runs. */
export const lentName = (root, path) =>
  versionless(relative(root, path).split(sep).join(posix.sep)).replace(/(\/index)?\.tsx?$/, '');

/* What a file outside a tool's folder is to a package of the tool (etalii.adp spec 116, part I): the public face of
   another tool, which a package takes from the version of that tool that runs (src/core/loader/loaded.ts, lendFaces), named by
   the tool; or what Plicea lends. On the pages' side the faces of the tools of a set whose tools can be loaded in another
   version are; on the service's side those of every set, since the service loads every set from its packages, but a file
   of a tool that Plicea's own code imports (src/core, src/service), which there is one of, and Plicea lends it. Code
   several tools share is a tool of its own too (library-geo, library-graph-query), so no package carries code that is
   not its tool's. */
export function reachedAs(root, path, side = 'client') {
  for (const set of PACKAGED) {
    const at = join(root, set) + sep;
    if (!path.startsWith(at)) {
      continue;
    }
    const first = path.slice(at.length).split(sep)[0];
    if (first.startsWith('_')) {
      return {};
    }
    return heldByPlicea(root).has(lentName(root, path)) ? {} : { tool: first };
  }
  return {};
}
/* whether a file's code, with all it imports of Plicea, takes a module of Node */
const nodeNeeded = new Map();
function needsNode(path, seen = new Set()) {
  if (nodeNeeded.has(path)) {
    return nodeNeeded.get(path);
  }
  if (seen.has(path)) {
    return false;
  }
  seen.add(path);
  const needs = importsOf(readTextNow(path)).some(named => {
    if (named.startsWith('node:')) {
      return true;
    }
    if (!named.startsWith('.')) {
      return false;
    }
    const reached = resolved(path, named);
    return reached ? needsNode(reached, seen) : false;
  });
  nodeNeeded.set(path, needs);
  return needs;
}

/* The files of tools that Plicea holds itself, by the name they are lent by: those its own code imports (src/core,
   src/service), and the faces of other tools that what a tool serves of the storage contract takes (service/serve.ts:
   the IDE's git and its files, processes and network), which run in the program and the online version's worker alone,
   as does a face whose code needs Node.
   There is one of each, which Plicea lends as it has it, and no package offers it. */
const held = new Map();
/* The names of the tools whose code Plicea itself imports from under src/tools, read once for each clone. */
export function heldByPlicea(root) {
  if (held.has(root)) {
    return held.get(root);
  }
  const names = new Set();
  const toolsAt = join(root, 'src', 'tools') + sep;
  const take = (path, within) => {
    for (const named of importsOf(readTextNow(path))) {
      if (!named.startsWith('.')) {
        continue;
      }
      const reached = resolved(path, named);
      if (!reached || !reached.startsWith(toolsAt)) {
        continue;
      }
      if (within && reached.startsWith(within)) {
        take(reached, within);
      } else {
        names.add(lentName(root, reached));
      }
    }
  };
  const visit = folder => {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      const path = join(folder, entry.name);
      if (entry.isDirectory()) {
        if (entry.name !== 'node_modules' && entry.name !== 'gen') {
          visit(path);
        }
      } else if (/\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)) {
        take(path);
      }
    }
  };
  for (const folder of ['src/core', 'src/service']) {
    if (existsSync(join(root, folder))) {
      visit(join(root, folder));
    }
  }
  for (const folder of packagedTools(root)) {
    for (const start of STARTS.serve) {
      if (existsSync(join(folder, start))) {
        take(join(folder, start), folder + sep);
      }
    }
    /* a face whose code needs Node runs where the program runs alone, as what serves the storage does */
    for (const face of FACES.service) {
      const path = join(folder, `${face}.ts`);
      if (existsSync(path) && needsNode(path)) {
        names.add(lentName(root, path));
      }
    }
  }
  held.set(root, names);
  return names;
}
/* the tool whose public face a lent module is, where it is one: src/tools/<set>/<tool>/... of a set the build ships as
   packages */
export const faceOwner = name => PACKAGED.map(set => new RegExp(`^${set}/([^_/][^/]*)/`).exec(name)?.[1]).find(Boolean);
/* the public faces a tool's side offers others, as files of its folder: what both sides read, and what that side reads */
export const FACES = {
  client: ['public', 'client/public', 'disk/public'],
  service: ['public', 'service/public', 'disk/public'],
  serve: [],
};

/* the public faces a tool's side offers others, as files of its folder, but those Plicea holds itself (heldByPlicea) */
export const offeredFaces = (root, folder, side) =>
  FACES[side].filter(
    one => existsSync(join(folder, `${one}.ts`)) && !heldByPlicea(root).has(lentName(root, join(folder, `${one}.ts`))),
  );

/* what the files of a tool that a side starts from import of what is not the tool's own: the paths of its files, the
   names of what Plicea lends, the public faces of other tools, and the names of the packages */
export function outsideOf(root, folder, side) {
  const own = folder + sep;
  const files = [];
  const outside = new Set();
  const faces = new Set();
  const packages = new Set();
  /* what a public face the tool offers others takes of Plicea is lent as well; a package of npm it takes is copied
     into the package, as one that Plicea does not lend is (tool-package.mjs) */
  const visit = (path, offered = false) => {
    if (files.includes(path)) {
      return;
    }
    files.push(path);
    for (const named of importsOf(readTextNow(path))) {
      if (!named.startsWith('.')) {
        if (!offered) {
          packages.add(named);
        }
        continue;
      }
      const reached = resolved(path, named);
      if (!reached) {
        continue;
      }
      const as = reachedAs(root, reached, side);
      if (reached.startsWith(own)) {
        visit(reached, offered);
      } else if (as.tool) {
        faces.add(reached);
      } else {
        outside.add(reached);
      }
    }
  };
  for (const start of STARTS[side]) {
    if (existsSync(join(folder, start))) {
      visit(join(folder, start));
    }
  }
  for (const face of offeredFaces(root, folder, side)) {
    visit(join(folder, `${face}.ts`), true);
  }
  return {
    files,
    outside: [...outside].map(path => lentName(root, path)),
    faces: [...faces].map(path => lentName(root, path)),
    packages: [...packages],
  };
}

/* the folders of the tools of these sets, each that of the version Plicea is built with (src/tools/<set>/<tool>/<version>/):
   by default those that can be loaded in another version */
export const loadableTools = (root, sets = LOADABLE) =>
  sets.flatMap(set =>
    existsSync(join(root, set))
      ? readdirSync(join(root, set), { withFileTypes: true })
          .filter(
            one => one.isDirectory() && !one.name.startsWith('_') && one.name !== 'client' && one.name !== 'service',
          )
          .filter(one => versionOf(join(root, set, one.name)))
          .map(one => join(root, set, one.name, versionOf(join(root, set, one.name))))
      : [],
  );

/* the folders of the tools the build ships as packages */
export const packagedTools = root => loadableTools(root, PACKAGED);

/* the modules each side lends, each once, in the order of their names: the pages' to the tools that can be loaded in
   another version, the service's to every package */
export function lentModules(root) {
  /* JSX is written as calls of preact's runtime, which no import names */
  const sides = { client: new Set(['preact/jsx-runtime']), service: new Set(), serve: new Set() };
  for (const side of ['client', 'service', 'serve']) {
    for (const folder of packagedTools(root)) {
      const { outside, packages } = outsideOf(root, folder, side);
      for (const one of [...outside, ...packages]) {
        sides[side].add(one);
      }
    }
  }
  return {
    client: [...sides.client].sort(textOrder),
    service: [...sides.service].sort(textOrder),
    serve: [...sides.serve].sort(textOrder),
  };
}

/* What a page has before any tool is shown, which it lends at once: Preact and the page's own modules. Every other
   module the tools take (the public faces of the tools Plicea comes with, the packages of npm only tools use) a page lends when a
   version's code first takes it (src/core/loader/loaded.ts, lendFor), so that it carries no code of a tool until it shows one. */
const PAGE_HAS = name => name === 'preact' || name.startsWith('preact/') || name.startsWith('src/core/');

/* What the service side lends to a page that loads the service side of packages, as the shared view of a collaboration
   does: every module when a package first takes it (lendFor), so that the page carries none of them before. */
export function laterText(modules, root = resolve('.')) {
  const from = 'src/core/loader/service';
  const pathOf = name => {
    const path = name.startsWith('src/') ? posix.relative(from, versioned(root, name)) : name;
    return path.startsWith('.') || !name.startsWith('src/') ? path : './' + path;
  };
  return `/* What Plicea lends the service side of a package a page loads (src/core/loader/loaded.ts, lendFor): the modules of
   plicea:lent/service, each brought when a package first takes it, so that a page that loads them, as the shared
   view of a collaboration does, carries none of them before. */
import type { LentLater } from '${posix.relative(from, 'src/core/loader/loaded')}';

export const MODULES_LATER = {
${modules.map(name => `  '${name}': () => import('${pathOf(name)}'),`).join('\n')}
} satisfies LentLater;
`;
}

/* the text of the module that lends a side's modules, plicea:lent/<side> (tools.mjs), read as if it were in src/core/loader/<side>/ */
export function lendingText(side, modules, root = resolve('.')) {
  const from = `src/core/loader/${side}`;
  const id = at => `m${at}`;
  const pathOf = name => {
    const path = name.startsWith('src/') ? posix.relative(from, versioned(root, name)) : name;
    return path.startsWith('.') || !name.startsWith('src/') ? path : './' + path;
  };
  const now = side === 'client' ? modules.filter(PAGE_HAS) : modules;
  const later = side === 'client' ? modules.filter(name => !PAGE_HAS(name)) : [];
  const imported = now.map((name, at) => `import * as ${id(at)} from '${pathOf(name)}';`);
  return `/* What Plicea lends the code of a version of a tool it loads, on the ${side === 'client' ? 'pages' : 'service'}' side (src/core/loader/loaded.ts): every module the tools
   of ADP import of what is not their own, by the name a package asks for it by (tool-modules.mjs).${
     side === 'client'
       ? `
   MODULES are lent at once; MODULES_LATER, what no page has before a tool needs it, when a version's code first takes
   it (lendFor).`
       : ''
   } */
import type { LentModules${later.length ? ', LentLater' : ''} } from '${posix.relative(from, 'src/core/loader/loaded')}';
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

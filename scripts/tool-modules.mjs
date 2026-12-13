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

/* what the files of a tool that a side starts from import of what is not the tool's own: the paths of the files, and the
   names of the packages */
export function outsideOf(root, folder, side) {
  const own = folder + sep;
  const files = [];
  const outside = new Set();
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
      if (reached.startsWith(own)) visit(reached);
      else outside.add(reached);
    }
  };
  for (const start of STARTS[side]) if (existsSync(join(folder, start))) visit(join(folder, start));
  return { files, outside: [...outside].map(path => lentName(root, path)), packages: [...packages] };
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

/* the text of the gatherer that lends a side's modules, as written in src/tools/_<side>/ */
export function lendingText(side, modules) {
  const from = `src/tools/_${side}`;
  const id = at => `m${at}`;
  const imported = modules.map((name, at) => {
    const path = name.startsWith('src/') ? posix.relative(from, name) : name;
    return `import * as ${id(at)} from '${path.startsWith('.') || !name.startsWith('src/') ? path : './' + path}';`;
  });
  return `/* What Plicea lends the code of a version of a tool it loads, on the ${side === 'client' ? 'pages' : 'service'}' side (src/tools/loaded.ts): every module the tools
   of ADP import of what is not their own, by the name a package asks for it by (tool-modules.mjs). */
import type { LentModules } from '${posix.relative(from, 'src/tools/loaded')}';
${imported.join('\n')}

export const MODULES = {
${modules.map((name, at) => `  '${name}': ${id(at)},`).join('\n')}
} satisfies LentModules;
/* what each lent module holds, by its name: the declaration a package's code is written against */
export type Lent = typeof MODULES;
`;
}

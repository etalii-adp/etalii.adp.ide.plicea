/* What the Tool builder's worker holds of Plicea itself (src/tools/adp-users/code-tool-builder): the sources of the core
   and of every tool with their readmes and styles, the pages of docs/ that say how a tool is made, the declarations of
   the packages of npm a tool is written with, and what Plicea lends the code of a tool. An import of plicea:sources
   gives them (`sources`), so that a tool that is written in a project is checked against the very code it will run with,
   and an agent that writes one reads that code. A bundle holds them packed; a unit test reads them from this clone when
   it first asks. */
import { existsSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { readTextNow } from './files.mjs';
import { heldByPlicea, lentModules } from './tool-modules.mjs';
import { textOrder } from './order.mjs';

const NAME = 'plicea:sources';
/* the names a module Plicea lends had before, each with the one it has */
const FORMERLY = 'src/core/loader/formerly-lent.json';
/* a file larger than this is a table of data nobody writes a tool against */
const LARGEST = 200_000;
const KEPT = /\.(?:tsx?|css|json|md)$/;
/* and the templates of a tool, which its disk/wizard.ts takes in as texts (folder-texts.mjs) */
const TEMPLATE = /\/disk\/templates\/.*\.txt$/;
/* the pages that say how a tool is made and what it reaches */
const PAGES = ['tools', 'system-tools', 'kinds', 'architecture', 'project-format'];
/* the packages of npm whose declarations are held beside those Plicea lends (tool-modules.mjs), because the declarations
   of those are made of them */
const DECLARED = [
  '@preact/signals-core',
  '@types/mdast',
  '@types/unist',
  'entities',
  'mdast-util-gfm-autolink-literal',
  'mdast-util-gfm-footnote',
  'mdast-util-gfm-strikethrough',
  'mdast-util-gfm-table',
  'mdast-util-gfm-task-list-item',
  'mdast-util-to-markdown',
  'micromark-util-symbol',
  'micromark-util-types',
];
const DECLARES = /\.d\.[cm]?ts$/;
/* the package of npm a module is of */
const packageOf = name =>
  name
    .split('/')
    .slice(0, name.startsWith('@') ? 2 : 1)
    .join('/');

/* the files under a folder, but the tests of a tool and what is no source */
function walk(root, folder, take, kept = KEPT) {
  for (const entry of readdirSync(join(root, folder), { withFileTypes: true })) {
    const path = `${folder}/${entry.name}`;
    if (entry.isDirectory()) {
      if (entry.name !== 'tests' && entry.name !== 'node_modules') {
        walk(root, path, take, kept);
      }
    } else if (kept.test(entry.name) || TEMPLATE.test(path)) {
      take(path);
    }
  }
}

/** Every text the worker holds, by its path from the root of the repository, in the order of the paths: with the
    declarations of these packages of npm. */
export function sourceFiles(root, packages) {
  const files = {};
  const take = path => {
    const text = readTextNow(join(root, path));
    if (text.length <= LARGEST) {
      files[path] = text.replaceAll('\r\n', '\n');
    }
  };
  walk(root, 'src/core', take);
  walk(root, 'src/tools', take);
  for (const page of PAGES) {
    take(`docs/${page}.md`);
  }
  for (const name of new Set([...packages.map(packageOf), ...DECLARED])) {
    const at = `node_modules/${name}`;
    if (existsSync(join(root, at))) {
      take(`${at}/package.json`);
      walk(root, at, take, DECLARES);
    }
  }
  return Object.fromEntries(Object.entries(files).sort(([one], [other]) => textOrder(one, other)));
}

const kept = new Map();
/** All the worker holds: the files, what each side of a tool's code is lent, and what of the tools Plicea holds itself. */
export function sourcesOf(root) {
  let made = kept.get(root);
  if (!made) {
    const { client, service } = lentModules(root);
    const packages = [...client, ...service].filter(name => !name.startsWith('src/'));
    made = {
      files: sourceFiles(root, packages),
      lent: { client, service },
      held: [...heldByPlicea(root)].sort(textOrder),
      formerly: JSON.parse(readTextNow(join(root, FORMERLY))),
    };
    kept.set(root, made);
  }
  return made;
}

/** The plugin of esbuild that makes the module; with later, it is made where the bundle runs, of the clone at root. */
export function pliceaSources({ root = process.cwd(), later = false } = {}) {
  return {
    name: 'plicea-sources',
    setup(on) {
      on.onResolve({ filter: /^plicea:sources$/ }, () => ({ path: NAME, namespace: 'plicea-sources' }));
      on.onLoad({ filter: /.*/, namespace: 'plicea-sources' }, () => {
        if (later) {
          const from = `file://${resolve(root, 'scripts/plicea-sources.mjs')
            .replaceAll('\\', '/')
            .replace(/^(?!\/)/, '/')}`;
          return {
            /* imported by a name that is not written in the import, so that the bundle leaves it to Node */
            contents: `const from = ${JSON.stringify(from)};
export const sources = async () => (await import(from)).sourcesOf(${JSON.stringify(root)});`,
            loader: 'js',
          };
        }
        const packed = gzipSync(JSON.stringify(sourcesOf(root)), { level: 9 }).toString('base64');
        return {
          contents: `const packed = ${JSON.stringify(packed)};
export const sources = async () => {
  const bytes = Uint8Array.from(atob(packed), one => one.charCodeAt(0));
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
};`,
          loader: 'js',
        };
      });
    },
  };
}

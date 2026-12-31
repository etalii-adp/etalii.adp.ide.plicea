/* How the folders and files of the code depend on each other: in layers, never both ways between two folders, and in no
   circle of files (checks.mjs). */
import { statementsIn } from './statements.mjs';
import { textOrder } from './order.mjs';
import { Listed, OWN_FOLDER, bare, foundAt, lineOf, reachesIn, resolvedIn } from './checks-shared.mjs';

/* The layers of the code (modularity analysis F2): every folder of src/core and src/tools is in one area, and an area
   imports only areas of its own layer or below, so that the folders form no circle. From the bottom: what everything
   may use (the log, the contract's generated code), the rules and shapes a page and the storage share, git's port and
   its differences, the foundations of the tools (the platform and the loader, src/core/platform/ and src/core/loader/, the tool kit and contract of the page and the page's primitives it is built from, the
   tool-facing helpers of a collaboration, the form of a project on disk), the tools, the storage,
   git's two adapters, the Git store, the service, the pages, and the program that is started (src/service/). An
   import that goes up is refused unless checks.layers.json lists it with its reason, and an entry there that no
   longer imports goes from the list, so that the list only shrinks. Imports of types count as well: a type that goes up still ties the folders together. */
const LAYERS = [
  ['log', /^src\/core\/log\./, 0],
  ['contract', /^src\/core\/storage\/gen\//, 0],
  /* and what the symbols of the IDE hand the core (src/core/platform/kind/symbols.ts, etalii.adp spec 116), and the making of every
     id (src/core/platform/ids.ts), which the tools import and the storage hands on, the shapes a document is worked out with (shapes.ts), and the check that a value is there
     and a value of no known type as a text (src/core/platform/present.ts, texts/as-text.ts, drop.ts, fields.ts), and the asking again for a file (texts/repeated.ts), which every part may use, and the reading and writing of files by a path that
     does not climb (src/core/files.ts) */
  [
    'shared',
    /^src\/core\/(files\.|network\.|browser-kept\.|storage\/((rules|views)[./]|(text|merge-text|ids|documents|remotes|changes|backend|listeners)\.)|platform\/(ids|present|shapes|texts\/as-text|drop|fields|adp-file|git-state|kind\/symbols)\.)/,
    1,
  ],
  ['git-base', /^src\/core\/git\/(port\.|diff\/)/, 2],
  /* what a tool describes its sharing with, which collaborate's helpers (src/tools/base/collaborate/) are built on */
  ['collaborate-kit', /^src\/core\/storage\/collaborate\/(?!channel\.)/, 3],
  /* the shapes the page and its tools hand each other, which the kit, the page and the loader are built on */
  ['tool-contract', /^src\/core\/client\/contract\//, 3],
  ['tool-kit', /^src\/core\/client\/portal\/tool\//, 3],
  /* the symbols of the IDE (src/tools/ide/ide-symbols/): the icon set, how an icon is drawn, the icon of a command of a
     menu, the colors of an icon and the icons per domain. A system tool, and below the page's primitives and the tool
     kit, which draw with it; its icon picker is a tool's view like any other */
  ['symbols', /^src\/tools\/ide\/ide-symbols\/(client\/(icons|icon|menu-icons|public)\.|service\/|colours\.)/, 2],
  /* the page's own primitives, which the tool kit is built from: elements, dragging, popups, the ADP mark and addresses */
  [
    'page-base',
    /^src\/core\/client\/portal\/(dom|drag|dialogs\/popups|dialogs\/popups-shared|mark|pages|keys|symbols|page-base\/index)[./]/,
    3,
  ],
  ['disk', /^src\/core\/disk\//, 3],
  /* the Git store, which the git-storage tool serves, and what the tools serve the program */
  [
    'store-tools',
    /^src\/tools\/((?:external\/github|[\w-]+)\/[\w-]+\/service\/serve\.|base\/git-storage\/service\/|ide\/ide-(git|io)\/service\/)/,
    7,
  ],
  ['tools-framework', /^src\/core\/(platform|loader)\/|^src\/tools\/base\/library-designers\//, 3],
  ['tool', /^src\/tools\/(?:external\/github|[\w-]+)\/[\w-]+\//, 4],
  ['storage', /^src\/core\/storage\//, 5],
  ['git-adapters', /^src\/core\/git\/(browser|program)\//, 6],
  ['service', /^src\/core\/service\//, 8],
  ['client', /^src\/core\/client\//, 9],
  /* the program that is started: it starts the service and serves the pages, and nothing imports it */
  ['program', /^src\/service\//, 10],
];
const layerOf = file => LAYERS.find(([, pattern]) => pattern.test(file));

/* The imports that go up a layer (LAYERS), other than those checks.layers.json lists with a reason. */
export function layersIn(texts, allowed) {
  const upward = new Listed(Object.values(allowed).flatMap(group => group.imports));
  for (const [file, text] of Object.entries(texts)) {
    const from = /\.tsx?$/.test(file) && layerOf(file);
    for (const one of from ? reachesIn(file, text).filter(each => each.takes) : []) {
      /* a folder is imported by its index */
      const isFile = one.reached + '.ts' in texts || one.reached + '.tsx' in texts;
      const reached = isFile ? one.reached : `${one.reached}/index`;
      const to = layerOf(reached + '.ts');
      if (to && to[2] > from[2]) {
        upward.note(
          `${file} -> ${reached}`,
          foundAt(
            file,
            text,
            one.index,
            `${from[0]} imports ${reached}, of ${to[0]}, a layer above it; the layers go one way (checks.mjs, LAYERS)`,
          ),
        );
      }
    }
  }
  return upward.end(pair => `checks.layers.json: ${pair} no longer goes up; take it off the list`);
}

/* No two folders need each other (ADP-DEPEND-002; Peter, 2026-12-26): where the files of one folder import files of
   another, none of the other imports one of the first, types included, so that a folder can be read, tested and moved
   after what it builds on. A folder is a tool, one of the folders of the pages (src/core/client/<folder>/) or of the
   service (src/core/service/<folder>/), or any other folder of the core. A shape two folders share goes in the one
   below them, as src/core/platform/. */
const folderOf = file => {
  const tool = OWN_FOLDER.exec(file);
  if (tool) {
    return tool[0].slice(0, -1);
  }
  const parts = file.split('/');
  if (parts[1] === 'core' && parts.length > 3) {
    const deeper = (parts[2] === 'client' || parts[2] === 'service') && parts.length > 4;
    return parts.slice(0, deeper ? 4 : 3).join('/');
  }
  return parts.slice(0, 2).join('/');
};
/* the imports from one folder to another, by the two folders */
function betweenFolders(texts) {
  const between = new Map();
  for (const [file, text] of Object.entries(texts)) {
    if (!/\.tsx?$/.test(file) || file.includes('/gen/')) {
      continue;
    }
    const from = folderOf(file);
    for (const one of statementsIn(bare(text))) {
      const to = resolvedIn(texts, file, one.module);
      if (to && !to.includes('/gen/') && folderOf(to) !== from) {
        const pair = `${from} ${folderOf(to)}`;
        between.set(pair, [...(between.get(pair) ?? []), { file, line: lineOf(text, one.index), to }]);
      }
    }
  }
  return between;
}
/* The imports between two folders that import each other, said of the direction with the fewer of them. */
export function twoWayIn(texts) {
  const between = betweenFolders(texts);
  const found = [];
  for (const [pair, imports] of between) {
    const [from, to] = pair.split(' ');
    const back = between.get(`${to} ${from}`);
    if (!back || imports.length > back.length || (imports.length === back.length && from > to)) {
      continue;
    }
    for (const one of imports) {
      found.push(
        `${one.file}:${one.line}: ${from} imports ${one.to}, and ${to} imports ${from} (${back[0].file}); a shape both use goes in a folder below them (ADP-DEPEND-002)`,
      );
    }
  }
  return found;
}

/* No two files need each other (Peter, 2026-12-13): an import, of a type as well, that leads back to the file it comes
   from, however many files it goes through, is refused, so that every file can be read, tested and moved after what it
   builds on. The composition roots are left out, which import what they compose by design: the tools a page or the
   program is given (tools-given.ts, tools-loaded.ts, tools-packaged.ts). */
const COMPOSED = /(\/tools-given|\/tools-loaded|\/tools-packaged)\.tsx?$/;
/* The strongly connected files, by Tarjan's walk, with a stack of its own so that a long chain cannot overflow. */
class Circles {
  found = [];
  #edges;
  #index = new Map();
  #low = new Map();
  #stack = [];
  #onStack = new Set();
  /* the files the walk is in, each with how many of its imports it went through */
  #walk = [];
  constructor(edges) {
    this.#edges = edges;
    for (const file of edges.keys()) {
      if (!this.#index.has(file)) {
        this.#enter(file);
        this.#go();
      }
    }
  }
  #enter(file) {
    this.#low.set(file, this.#index.size);
    this.#index.set(file, this.#index.size);
    this.#stack.push(file);
    this.#onStack.add(file);
    this.#walk.push({ file, at: 0 });
  }
  #lower(file, to) {
    this.#low.set(file, Math.min(this.#low.get(file), to));
  }
  #go() {
    while (this.#walk.length) {
      const top = this.#walk.at(-1);
      const to = this.#edges.get(top.file)[top.at++];
      if (to === undefined) {
        this.#leave(top.file);
      } else if (!this.#index.has(to)) {
        this.#enter(to);
      } else if (this.#onStack.has(to)) {
        this.#lower(top.file, this.#index.get(to));
      }
    }
  }
  #leave(file) {
    this.#walk.pop();
    const parent = this.#walk.at(-1);
    if (parent) {
      this.#lower(parent.file, this.#low.get(file));
    }
    if (this.#low.get(file) !== this.#index.get(file)) {
      return;
    }
    const circle = this.#stack.splice(this.#stack.lastIndexOf(file));
    for (const one of circle) {
      this.#onStack.delete(one);
    }
    if (circle.length > 1) {
      this.found.push(circle.sort(textOrder));
    }
  }
}
/* The cycles of static imports between the modules of src/, each as the files it goes through. */
export function cyclesIn(texts) {
  const code = Object.fromEntries(
    Object.entries(texts).filter(([file]) => /\.tsx?$/.test(file) && !COMPOSED.test(file)),
  );
  const importsOf = (file, text) =>
    [...bare(text).matchAll(/(?:\bfrom\s+|\bimport\s*(?:\(\s*)?)'(\.[^']*)'/g)]
      .map(m => resolvedIn(code, file, m[1].replace(/\.(mjs|js)$/, '')))
      .filter(Boolean);
  const edges = new Map(Object.entries(code).map(([file, text]) => [file, [...new Set(importsOf(file, text))]]));
  return new Circles(edges).found.map(
    circle =>
      `${circle[0]}: ${circle.length} files import each other (${circle.join(', ')}); a shape they share goes in a file of its own that none of them imports back`,
  );
}

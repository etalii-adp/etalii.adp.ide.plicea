/* What the declarations of the tools and the tool kit reach through their imports, and what stands in the folders of
   the tools (checks.mjs). */
import { ofTypes, statementsIn } from './statements.mjs';
import {
  CONTRACT,
  TOOL_SIDE,
  bare,
  behind,
  importedIn,
  inToolFolder,
  isToolFolder,
  reachedBy,
  resolvedIn,
  tools,
} from './checks-shared.mjs';

/* The storage reads what a tool declares of itself (its kind, the shape of its document, what a new item starts with)
   in a page and in the program alike, so a declaration that the storage reaches imports nothing of a
   page: nothing of src/core/client/portal/ and no Preact, its types aside, which are gone once it is built. Each is followed from
   the storage through every file it reaches in a tool's folder. */
const PAGE_ONLY = /^(preact)(\/|$)/;
const TYPE_ONLY = /^\s*(import|export)\s+type\b/;
/* the modules a file imports, its types aside, each with the file among the texts it is of */
const followed = (texts, file) =>
  bare(texts[file])
    .split('\n')
    .filter(line => !TYPE_ONLY.test(line))
    .flatMap(importedIn)
    .map(({ named }) => ({ named, to: resolvedIn(texts, file, named) }));
/* the files of the tools the storage reads itself, each with the file behind the storage it is read through */
function readByStorage(texts) {
  const via = new Map();
  for (const file of Object.keys(texts).filter(behind)) {
    for (const { to } of followed(texts, file)) {
      if (to && inToolFolder(to) && !via.has(to)) {
        via.set(to, file);
      }
    }
  }
  return via;
}
/* whether an import, by its name and what it reaches, is of a page */
const isOfPage = (file, named) =>
  (reachedBy(file, named) || named).startsWith('src/core/client/portal/') || PAGE_ONLY.test(named);
/* Where a declaration of a tool, which the storage reads, imports something of a page, followed through its imports. */
export function declarationsIn(texts) {
  const found = [];
  const via = readByStorage(texts);
  /* a file that is added while this goes through them is gone through as well */
  for (const [file, from] of via) {
    for (const { named, to } of followed(texts, file)) {
      if (isOfPage(file, named)) {
        found.push(
          `${file}: the storage reads it (through ${from}), and it imports ${named}, which is of a page; a declaration of a tool imports nothing of a page`,
        );
      } else if (to && isToolFolder(to) && !via.has(to)) {
        via.set(to, from);
      }
    }
  }
  return found;
}

/* What src/core/client/portal/tool/ imports, to the end, leaving types aside: none of the modules the window's state is kept in
   or reached through, and not the page's side of the contract. A part of the kit that held state of the window, or
   reached it past the host, would be a second way between a tool and the page. The modules of the contract import
   types alone. */
const WINDOW =
  /^src\/core\/client\/portal\/(ide\/(state|storage|open|model|edits|kinds|tool-host|window\/(portal|shell|docks)|documents\/(views|document-area))|dialogs\/popups|pages)(\/[\w-]+)?(\.tsx?)?$|^src\/core\/storage\/index\.ts$/;
/* what one module of the kit or the contract reaches, through its imports and leaving types aside */
function reachedFromKit(texts, start) {
  const found = [];
  /* the files that are reached, each with the way there; one that is added while this goes through them is gone through
     as well, and one that keeps the window's state is as far as it goes */
  const ways = new Map([[start, [start]]]);
  for (const [file, way] of ways) {
    if (WINDOW.test(file)) {
      continue;
    }
    for (const { module } of statementsIn(bare(texts[file])).filter(one => !ofTypes(one))) {
      if (CONTRACT.test(start) && file === start) {
        found.push(`${start}: imports ${module}; it imports types alone, and the page provides what it stands for`);
      }
      const to = resolvedIn(texts, file, module);
      if (!to || ways.has(to)) {
        continue;
      }
      ways.set(to, [...way, to]);
      if (WINDOW.test(to)) {
        found.push(
          `${start}: reaches ${to}, which keeps the window's state (${[...way, to].join(' > ')}); the kit holds nothing of the window, and what a tool asks of it goes through the host`,
        );
      }
    }
  }
  return found;
}
/* Where the tool kit (src/core/client/portal/tool/) reaches, through its imports and leaving types aside, a module
   that keeps the window's state. */
export function toolSideIn(texts) {
  return Object.keys(texts)
    .filter(file => file.startsWith(TOOL_SIDE) || CONTRACT.test(file))
    .flatMap(start => reachedFromKit(texts, start));
}

const NOT_OF_PAGE = /^src\/tools\/(?:external\/github|[^/]+)\/[^/]+\/(?:service|format|disk)\//;
const OF_PAGE = /^src\/tools\/(?:external\/github|[^/]+)\/[^/]+\/client\//;
/* What a person changes on a page, an agent changes too, and a check reads what both left. So what changes a document of
   a tool, and what works out something from it, is in the tool's format/ folder, or beside its document, and never in
   client/, which draws: nothing a tool does behind the storage, in its format or on a disk reaches into client/, in
   its own folder or in that of another tool. A type is refused as well, since it belongs with what it describes. */
export function editsIn(texts) {
  return Object.entries(texts)
    .filter(([file]) => NOT_OF_PAGE.test(file) && /\.tsx?$/.test(file))
    .flatMap(([file, raw]) =>
      [...bare(raw).matchAll(/\bfrom\s+'([^']+)'|\bimport\(\s*'([^']+)'/g)]
        .map(m => m[1] ?? m[2])
        .filter(named => OF_PAGE.test(reachedBy(file, named) || ''))
        .map(
          named =>
            `${file}: imports ${named}, of a page; what a person, an agent and a check share of a tool is in its format/ folder`,
        ),
    );
}

/* Code that several tools share is a tool of its own, without a kind, which they need and borrow from as from any other
   (library-geo, library-graph-query): a library outside every tool, which no version and no package has, could not
   be consumed as a tool's code is. So no folder of a set starts with _. */
export function sharedFoldersIn(texts) {
  const found = new Set();
  for (const file of Object.keys(texts)) {
    const m = /^src\/tools\/([^_/][^/]*)\/(_[^/]+)\//.exec(file);
    if (m) {
      found.add(
        `src/tools/${m[1]}/${m[2]}/: code several tools share is a tool of its own, without a kind, which they name in their needs and import through its public face`,
      );
    }
  }
  return [...found];
}

/* No code of one tool is anywhere in src/tools but in that tool's folder (Peter, 2026-12-14): every folder of a set is
   a tool (it has a tool.ts), and the code no tool owns, the contract every tool goes by, is in the core
   (src/core/platform/, src/core/loader/) and imports no tool. Code of one tool goes in its folder, and
   code several tools share is a tool of its own (library-geo, library-markdown), which they need. */
/* the folder of a set that a file is in, which is that of a tool */
const ownerOf = file => /^(src\/tools\/(?:external\/github|[^_/][^/]*)\/[^_/][^/]*)\//.exec(file)?.[1];
/* what is wrong with a file of src/tools that is in no folder of a set */
function unownedIn(file, raw) {
  if (/^src\/tools\/[^_/][^/]*\/[^/]+$/.test(file)) {
    return [`${file}: a set holds its tools alone; code of a tool goes in its folder`];
  }
  return [...bare(raw).matchAll(/\bfrom\s+'([^']+)'|\bimport\(\s*'([^']+)'/g)]
    .map(m => ownerOf(reachedBy(file, m[1] ?? m[2]) + '/'))
    .filter(Boolean)
    .map(
      to =>
        `${file}: imports ${to.slice(tools.length)}, of one tool; code no tool owns imports none, and code of a tool goes in its folder`,
    );
}
/* The code of a tool outside the folder of one. */
export function outsideToolsIn(texts) {
  const found = Object.entries(texts)
    .filter(([file]) => file.startsWith(tools) && /\.tsx?$/.test(file))
    .flatMap(([file, raw]) => {
      const owner = ownerOf(file);
      if (!owner) {
        return unownedIn(file, raw);
      }
      return `${owner}/tool.ts` in texts ? [] : [`${owner}/: a folder of a set is a tool, with a tool.ts`];
    });
  return [...new Set(found)];
}

/* No file of src/tools/ is generated (Peter, 2026-12-15): what is made of the tools' folders, the sets the tests take,
   what a page says of the tools before it loads them and what Plicea lends a package, is made while a bundle is made
   (scripts/tools.mjs, toolSources), so that a tool is added and taken away by its folder alone and nothing names it. */
export function generatedIn(paths) {
  return paths
    .filter(file => /^(src\/tools|test\/support\/tools)\/.*\.generated\.[cm]?[jt]sx?$/.test(file))
    .map(
      file =>
        `${file}: no file of the tools is generated; what is made of their folders is made while a bundle is made (scripts/tools.mjs), and node scripts/tools.mjs takes away what an earlier one wrote`,
    );
}

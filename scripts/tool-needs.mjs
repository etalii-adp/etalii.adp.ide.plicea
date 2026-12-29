/* What a tool says it depends on, read from the text of its tool.ts, so that the
   checks, the scripts that take tools away and make packages of them, and the tests read it in one way without running
   it (src/core/platform/kind.ts, ToolNeed):

     export const needs = [
       { tool: 'ide-shell' },
       { tool: 'ide-collaboration', optional: true },
       { tool: 'library-geo', range: '^1.2.0' },
     ] as const satisfies readonly ToolNeed[];

   Each need names a tool by its folder, the versions of it that fit as an npm semantic version range (range,
   https://docs.npmjs.com/cli/v6/using-npm/semver) where they are not the usual ones (USUAL_RANGE), and whether the tool runs without it (optional). Code that several tools share is a
   tool of its own too, without a kind (library-geo, library-graph-query), which they need as any other. */
import { existsSync, readdirSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { readTextNow } from './files.mjs';

/* the versions that fit a need that says no range (src/core/platform/kind.ts, USUAL_RANGE): a package says it out */
export const USUAL_RANGE = '>=0.0.1 <1.0.0';

/* the text of a list that a file exports under a name, from its [ to its matching ] */
function listText(text, name) {
  const start = new RegExp(String.raw`^export const ${name} = \[`, 'm').exec(text);
  if (!start) {
    return undefined;
  }
  let depth = 0;
  for (let at = start.index + start[0].length - 1; at < text.length; at++) {
    if (text[at] === '[') {
      depth++;
    } else if (text[at] === ']' && --depth === 0) {
      return text.slice(start.index + start[0].length, at);
    }
  }
  throw new Error(`export const ${name} = [ is not closed`);
}

/* the needs a statement's text says, each { tool, range, optional? }, with the usual range where it says none; a need that is no such object is refused */
export function needsIn(text) {
  const list = listText(text, 'needs');
  if (list === undefined) {
    return [];
  }
  const needs = [];
  const rest = list.replace(/\{([^{}]*)\}/g, (_, body) => {
    const need = {};
    for (const m of body.matchAll(/\b(\w+):\s*(?:'([^']*)'|(true))/g)) {
      need[m[1]] = m[2] ?? true;
    }
    if (typeof need.tool !== 'string' || !['string', 'undefined'].includes(typeof need.range)) {
      throw new Error(`a need says no tool, or a range that is no text: {${body}}`);
    }
    needs.push({
      tool: need.tool,
      range: need.range ?? USUAL_RANGE,
      ...(need.optional === true ? { optional: true } : {}),
    });
    return '';
  });
  if (rest.replace(/[\s,]/g, '')) {
    throw new Error(`the needs hold what is no { tool } of a tool: ${rest.trim()}`);
  }
  return needs;
}

/* the places a statement's text says the tool runs on (src/core/platform/kind.ts, ToolPlace):
     export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];
   nothing where it says none, as one made before tools did */
export function runsOnIn(text) {
  const list = listText(text, 'runsOn');
  return list === undefined ? undefined : [...list.matchAll(/'([^']*)'/g)].map(one => one[1]);
}

/* A tool's folder holds a folder for each version of it, named as the version (Peter, 2026-12-20):
   src/tools/<set>/<tool>/<version>/, as knowledge-causal-loop/0.0.1/, which holds everything of the tool at that version,
   its tool.ts and its package.json first. The version Plicea is built with is the newest there is a folder of. */
const VERSION = /^(\d+)\.(\d+)\.(\d+)(?:-[0-9A-Za-z.-]+)?$/;
/* The versions of a tool, from the folders of its tool folder that hold a tool.ts, oldest first. */
export function versionsOf(toolFolder) {
  if (!existsSync(toolFolder)) {
    return [];
  }
  return readdirSync(toolFolder, { withFileTypes: true })
    .filter(one => one.isDirectory() && VERSION.test(one.name) && existsSync(join(toolFolder, one.name, 'tool.ts')))
    .map(one => one.name)
    .sort((a, b) => {
      const [x, y] = [VERSION.exec(a), VERSION.exec(b)];
      for (const at of [1, 2, 3]) {
        if (x[at] !== y[at]) {
          return Number(x[at]) - Number(y[at]);
        }
      }
      /* a preview is before the release it precedes */
      return a.includes('-') === b.includes('-') ? a.localeCompare(b) : a.includes('-') ? -1 : 1;
    });
}
/* the version of a tool Plicea is built with: nothing where its folder has no version */
export const versionOf = toolFolder => versionsOf(toolFolder).at(-1);
/* The folder a tool's code is in, with the tool's name: of a tool's folder that of a version (the one asked for where
   there is a folder of it, else the newest), and of a folder of a version itself. A folder with a tool.ts of its own
   and no version is taken as it is, as a tool made elsewhere may be. Nothing where it is no tool's. */
export function toolSource(folder, version) {
  if (existsSync(join(folder, 'tool.ts'))) {
    return VERSION.test(basename(folder))
      ? { tool: basename(dirname(folder)), folder }
      : { tool: basename(folder), folder };
  }
  const at = version && existsSync(join(folder, version, 'tool.ts')) ? version : versionOf(folder);
  return at ? { tool: basename(folder), folder: join(folder, at) } : undefined;
}
/* A file of a tool by where it is without the folder of its version, src/tools/<set>/<tool>/..., from the root with /
   between: the name its code is lent by and the rules are written for, which is the same at every version */
const VERSIONED = /^(src\/tools\/(?:external\/github|[\w-]+)\/[\w-]+)\/\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?=\/|$)/;
export const versionless = file => file.replace(VERSIONED, '$1');
/* and back: where that file is at the version Plicea is built with */
const TOOL_FILE = /^(src\/tools\/(?:external\/github|[\w-]+)\/[\w-]+)\/(.*)$/;
/* A file named without its version, as src/tools/<set>/<tool>/<file>, named with the newest version of its tool. */
export function versioned(root, name) {
  const m = TOOL_FILE.exec(name);
  const version = m && versionOf(join(root, m[1]));
  return version ? `${m[1]}/${version}/${m[2]}` : name;
}
/* whether a folder is a tool's: it has a folder of a version */
export const isTool = toolFolder => versionsOf(toolFolder).length > 0;

/* what a tool's folder says of itself: its tool.ts; empty where it has none */
export function statementOf(folder) {
  return existsSync(join(folder, 'tool.ts')) ? readTextNow(join(folder, 'tool.ts')) : '';
}

/* What a tool's disk/ folder adds to what its tool.ts says (src/core/platform/kind.ts, ToolShared): what a new item starts
   with (newExampleFile where a person adds it, newEmptyFile where the agent does), what it brings the New Project wizard (wizard), and its form on disk (form or folder, and unnamed
   where it reads files that name no kind). Each is a member of the tool's statement of that name, exported under it by
   the file named; the packages and what tools.mjs makes while bundling (tool-package.mjs, sideEntry) put the statement together, so that
   the tool.ts that a page imports for the kind alone takes in none of them. */
export const DISK_PARTS = [
  ['newExampleFile', 'disk/starter'],
  ['newEmptyFile', 'disk/starter'],
  ['newFolder', 'disk/starter'],
  ['wizard', 'disk/wizard'],
  ['form', 'disk/disk'],
  ['folder', 'disk/disk'],
  ['unnamed', 'disk/disk'],
];
/* the parts of DISK_PARTS a tool's folder has, each as [member, file without its ending] */
export function diskPartsOf(folder) {
  return DISK_PARTS.filter(([name, file]) => {
    const path = join(folder, `${file}.ts`);
    return existsSync(path) && new RegExp(`^export (const|function|let) ${name}\\b`, 'm').test(readTextNow(path));
  });
}

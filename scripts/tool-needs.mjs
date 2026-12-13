/* What a tool says it depends on, read from the text of its tool.ts, so that the
   checks, the scripts that take tools away and make packages of them, and the tests read it in one way without running
   it (src/tools/kind.ts, ToolNeed):

     export const needs = [
       { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
       { tool: 'ide-collaboration', range: '>=0.0.1 <1.0.0', optional: true },
     ] as const satisfies readonly ToolNeed[];
     export const libraries = ['geo'];

   Each need names a tool by its folder, the versions of it that fit as an npm semantic version range (range,
   https://docs.npmjs.com/cli/v6/using-npm/semver), and whether the tool runs without it (optional). A library of its set (src/tools/<set>/_lib/<name>/) is no
   tool and has no version: it is named in libraries. */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/* the text of a list that a file exports under a name, from its [ to its matching ] */
function listText(text, name) {
  const start = new RegExp(String.raw`^export const ${name} = \[`, 'm').exec(text);
  if (!start) return undefined;
  let depth = 0;
  for (let at = start.index + start[0].length - 1; at < text.length; at++) {
    if (text[at] === '[') depth++;
    else if (text[at] === ']' && --depth === 0) return text.slice(start.index + start[0].length, at);
  }
  throw new Error(`export const ${name} = [ is not closed`);
}

/* the needs a statement's text says, each { tool, range, optional? }; a need that is no such object is refused */
export function needsIn(text) {
  const list = listText(text, 'needs');
  if (list === undefined) return [];
  const needs = [];
  const rest = list.replace(/\{([^{}]*)\}/g, (_, body) => {
    const need = {};
    for (const m of body.matchAll(/(\w+):\s*(?:'([^']*)'|(true))/g)) need[m[1]] = m[2] ?? true;
    if (typeof need.tool !== 'string' || typeof need.range !== 'string')
      throw new Error(`a need says no tool and range: {${body}}`);
    needs.push({
      tool: need.tool,
      range: need.range,
      ...(need.optional === true ? { optional: true } : {}),
    });
    return '';
  });
  if (rest.replace(/[\s,]/g, ''))
    throw new Error(`the needs hold what is no { tool, range } of a tool: ${rest.trim()}`);
  return needs;
}

/* the libraries of its set a statement's text names */
export function librariesIn(text) {
  const list = listText(text, 'libraries') ?? '';
  return [...list.matchAll(/'([\w-]+)'/g)].map(m => m[1]);
}

/* what a tool's folder says of itself: its tool.ts; empty where it has none */
export function statementOf(folder) {
  return existsSync(join(folder, 'tool.ts')) ? readFileSync(join(folder, 'tool.ts'), 'utf8') : '';
}

/* What a tool's disk/ folder adds to what its tool.ts says (src/tools/kind.ts, ToolShared): what a new item starts
   with (starter), what it brings the New Project wizard (wizard), and its form on disk (form or folder, and unnamed
   where it reads files that name no kind). Each is a member of the tool's statement of that name, exported under it by
   the file named; the gatherers (tools.mjs) and the packages (tool-package.mjs) put the statement together, so that
   the tool.ts that a page imports for the kind alone takes in none of them. */
export const DISK_PARTS = [
  ['starter', 'disk/starter'],
  ['wizard', 'disk/wizard'],
  ['form', 'disk/disk'],
  ['folder', 'disk/disk'],
  ['unnamed', 'disk/disk'],
];
/* the parts of DISK_PARTS a tool's folder has, each as [member, file without its ending] */
export function diskPartsOf(folder) {
  return DISK_PARTS.filter(([name, file]) => {
    const path = join(folder, `${file}.ts`);
    return (
      existsSync(path) && new RegExp(`^export (const|function|let) ${name}\\b`, 'm').test(readFileSync(path, 'utf8'))
    );
  });
}

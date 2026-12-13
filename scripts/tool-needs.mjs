/* What a tool says it depends on, read from the text of its kind.ts (or its tool.ts, where it has no kind), so that the
   checks, the scripts that take tools away and make packages of them, and the tests read it in one way without running
   it (src/tools/kind.ts, ToolNeed):

     export const needs = [
       { tool: 'ide-shell', min: '0.0.1', max: '1.0.0' },
       { tool: 'ide-collaboration', min: '0.0.1', max: '1.0.0', optional: true },
     ] as const satisfies readonly ToolNeed[];
     export const libraries = ['geo'];

   Each need names a tool by its folder, the lowest version of it that fits (min) and the first that no longer does
   (max), and whether the tool runs without it (optional). A library of its set (src/tools/<set>/_lib/<name>/) is no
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

/* the needs a statement's text says, each { tool, min, max, optional? }; a need that is no such object is refused */
export function needsIn(text) {
  const list = listText(text, 'needs');
  if (list === undefined) return [];
  const needs = [];
  const rest = list.replace(/\{([^{}]*)\}/g, (_, body) => {
    const need = {};
    for (const m of body.matchAll(/(\w+):\s*(?:'([^']*)'|(true))/g)) need[m[1]] = m[2] ?? true;
    if (typeof need.tool !== 'string' || typeof need.min !== 'string' || typeof need.max !== 'string')
      throw new Error(`a need says no tool, min and max: {${body}}`);
    needs.push({
      tool: need.tool,
      min: need.min,
      max: need.max,
      ...(need.optional === true ? { optional: true } : {}),
    });
    return '';
  });
  if (rest.replace(/[\s,]/g, ''))
    throw new Error(`the needs hold what is no { tool, min, max } of a tool: ${rest.trim()}`);
  return needs;
}

/* the libraries of its set a statement's text names */
export function librariesIn(text) {
  const list = listText(text, 'libraries') ?? '';
  return [...list.matchAll(/'([\w-]+)'/g)].map(m => m[1]);
}

/* what a tool's folder says of itself: its kind.ts, or its tool.ts where it has no kind; empty where it has neither */
export function statementOf(folder) {
  for (const name of ['kind.ts', 'tool.ts'])
    if (existsSync(join(folder, name))) return readFileSync(join(folder, name), 'utf8');
  return '';
}

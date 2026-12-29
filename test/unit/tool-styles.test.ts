/* The style sheets of the tools are on one page together, and each only where its tool is: so a tool styles its own
   classes, what more than one draws is styled by the shared ones (src/core/client/) or by a tool that it needs, and no
   two tools give one class two looks. */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { test } from 'node:test';
import { USER_STATEMENTS } from '../../src/core/service/workspace/tools/tools-given';

const NAMED = USER_STATEMENTS.named ?? {};

const sheets = (folder: string): string[] =>
  readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter(one => one.isFile() && one.name.endsWith('.css'))
    .map(one => join(one.parentPath, one.name));
/* the selectors of a sheet, without its comments and what its rules say */
const selectorsOf = (file: string): string[] =>
  readFileSync(file, 'utf8')
    .replace(/\/\*[^]*?\*\//g, '')
    .replace(/url\([^)]*\)/g, '')
    .split(/[{},]/)
    .map(part => part.trim())
    .filter(part => part.startsWith('.'));
/* a class of a tool's own has a - in its name; one word, as on or dragging, says how something stands */
const classesOf = (selector: string): string[] => selector.match(/\.[a-z]\w*-[\w-]+/g) ?? [];
const toolOf = (file: string): string => basename(dirname(/^.*\/\d+\.\d+\.\d+\//.exec(file)?.[0].slice(0, -1) ?? ''));

test('no tool gives a look to a class of a tool that it does not need', () => {
  const shared = new Set(sheets('src/core/client').flatMap(selectorsOf).flatMap(classesOf));
  const tools = sheets('src/tools').map(file => ({ tool: toolOf(file), selectors: selectorsOf(file) }));
  /* whose a class is: the tools whose sheet begins a selector with it alone, so that it holds on the whole page */
  const owners = new Map<string, Set<string>>();
  for (const { tool, selectors } of tools) {
    for (const selector of selectors) {
      const [one, beside] = classesOf(selector.split(/[\s>+~]/)[0] ?? '');
      if (one && !beside && !shared.has(one)) {
        owners.set(one, (owners.get(one) ?? new Set()).add(tool));
      }
    }
  }
  const needs = (tool: string): Set<string> => {
    const said = NAMED[tool];
    return new Set([tool, ...(said?.needs ?? []).map(one => one.tool)]);
  };
  const found = tools.flatMap(({ tool, selectors }) =>
    selectors.flatMap(classesOf).flatMap(one => {
      const others = [...(owners.get(one) ?? [])].filter(other => !needs(tool).has(other));
      return others.length ? [`${tool} styles ${one}, which ${others.join(' and ')} styles for the whole page`] : [];
    }),
  );
  assert.deepEqual([...new Set(found)], []);
});

/* Which tests a pull request's light run needs, from the files it changed against its base:
   node .github/select-tests.mjs <base commit> [<head commit>, HEAD where none is given], which writes scope, tools and removable to $GITHUB_OUTPUT (and prints
   them). tools and removable are * for every tool and - for none.

   scope is
   - docs: only documentation changed (*.md, docs/), and no test runs;
   - tools: only the folders of some tools changed (src/tools/<set>/<tool>/, at any version), with the tests of
     test/unit/ and test/e2e/ maybe; the unit tests run of test/unit/ and of those tools, and the tools are taken away;
   - all: anything else changed, as src/core/, src/service/, scripts/, examples/, package.json or a workflow, and every
     unit test runs, as every tool is taken away.

   tools is the tools whose tests run: the changed tools and every tool that names one of them in its needs, followed
   to the end, optional needs as well, since the tests of a tool that work with another one are in its tests/with-<tool>/.
   A changed tool that so many need (CORE_REACH) that the selection would be nearly all of them makes the scope all.

   removable is the tools that are taken away (test/tools/removable.mjs): the changed tools. That a changed tool starts
   to know another one, which shows only when that other one is taken away, is found each night, when every tool is
   taken away (.github/workflows/tools.yml).

   The browser tests do not run on a pull request at all: the merge queue runs every test on what a pull request would
   make of develop, and only what passed there is merged (Peter's choice of 2026-12-20, etalii-adp CI time inventory). */
import { execFileSync } from 'node:child_process';
import { appendFileSync, readdirSync } from 'node:fs';
import { dirname, join, sep } from 'node:path';
import { programOf } from '../scripts/programs.mjs';
import { needsIn, statementOf, versionOf } from '../scripts/tool-needs.mjs';

/* a changed tool needed by this many tools or more runs everything: ide-symbols, ide-shell, ide-hierarchy, ide-links,
   ide-collaboration, library-markdown, collaborate and library-designers are needed by 26 to 73 of the 104 tools, the
   next one by 23 */
const CORE_REACH = 20;
const ROOT = 'src/tools';

const base = process.argv[2];
if (!base) {
  throw new Error('node .github/select-tests.mjs <base commit>');
}
const changed = execFileSync(programOf('git').command, ['diff', '--name-only', base, process.argv[3] ?? 'HEAD'], {
  encoding: 'utf8',
})
  .split('\n')
  .filter(Boolean);

/* every tool below src/tools/, by its folder's name, with the folder of the version Plicea is built with */
const tools = new Map();
const walk = folder => {
  for (const one of readdirSync(folder, { withFileTypes: true })) {
    if (!one.isDirectory() || one.name.startsWith('_')) {
      continue;
    }
    const at = join(folder, one.name);
    const version = versionOf(at);
    if (version) {
      tools.set(one.name, join(at, version));
    } else {
      walk(at);
    }
  }
};
walk(ROOT);
const needs = new Map([...tools].map(([name, at]) => [name, needsIn(statementOf(at)).map(need => need.tool)]));
const neededBy = new Map([...tools.keys()].map(name => [name, []]));
for (const [name, list] of needs) {
  for (const one of list) {
    neededBy.get(one)?.push(name);
  }
}
const reach = (start, next) => {
  const seen = new Set([start]);
  const open = [start];
  while (open.length) {
    for (const one of next(open.pop()) ?? []) {
      if (!seen.has(one)) {
        seen.add(one);
        open.push(one);
      }
    }
  }
  return seen;
};

/* the tool a changed file is in: the folder below src/tools/ that holds the tool's folders of its versions; nothing
   where no tool has it (a tool that was taken away, or a file of src/tools/ itself) */
const toolOf = file => {
  const parts = file.split('/');
  for (let at = 2; at < parts.length - 1; at++) {
    if (
      tools.has(parts[at]) &&
      dirname(tools.get(parts[at])).split(sep).join('/') === parts.slice(0, at + 1).join('/')
    ) {
      return parts[at];
    }
  }
  return undefined;
};
const documentation = file => file.endsWith('.md') || file.startsWith('docs/');

let scope = 'docs';
const touched = new Set();
for (const file of changed) {
  if (documentation(file)) {
    continue;
  }
  const tool = file.startsWith(`${ROOT}/`) ? toolOf(file) : undefined;
  if (tool) {
    touched.add(tool);
    if (scope === 'docs') {
      scope = 'tools';
    }
  } else if ((file.startsWith('test/unit/') && file.endsWith('.test.ts')) || file.startsWith('test/e2e/')) {
    /* the tests of test/unit/ run on every pull request, and the browser tests in the merge queue; what the unit
       tests share in test/unit/ is read by the tests of the tools as well, and runs everything */
    if (scope === 'docs') {
      scope = 'tools';
    }
  } else {
    scope = 'all';
  }
}
const affected = new Set([...touched].flatMap(one => [...reach(one, name => neededBy.get(name))]));
const wide = [...touched].filter(one => reach(one, name => neededBy.get(name)).size >= CORE_REACH);
if (wide.length) {
  scope = 'all';
}

/* a list as the tests read it (UNIT_TOOLS, TOOLS_ONLY): * for every tool, - for none */
const listed = names =>
  scope !== 'tools' ? '*' : names.size ? [...names].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)).join(' ') : '-';
const out = { scope, tools: listed(affected), removable: listed(touched) };
console.log(`${changed.length} files changed; the light run's scope is ${scope}.`);
if (wide.length) {
  console.log(`Changed tools that many tools need: ${wide.join(', ')}.`);
}
if (scope === 'tools') {
  console.log(`Unit tests of: ${affected.size ? out.tools : 'no tool'}.`);
  console.log(`Taken away: ${touched.size ? out.removable : 'no tool'}.`);
}
if (process.env.GITHUB_OUTPUT) {
  appendFileSync(
    process.env.GITHUB_OUTPUT,
    Object.entries(out)
      .map(([key, value]) => `${key}=${value}\n`)
      .join(''),
  );
}

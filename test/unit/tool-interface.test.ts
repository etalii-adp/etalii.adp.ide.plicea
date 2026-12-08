/* The contract between the page and its tools (src/client/common/tool/): every name of the kit and everything the host
   offers is something a tool uses, so that it says what the tools need of the page and no more. */
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';

async function sources(dir: string): Promise<string[]> {
  const found: string[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) found.push(...(await sources(path)));
    else if (/\.tsx?$/.test(entry.name)) found.push(path);
  }
  return found;
}
/* the files of the tools that the page reads: of a tool's client/ folder and beside it, and the gatherers and
   contracts of the page (src/tools/<set>/client/, src/tools/client/) */
const toolSources = async (): Promise<string[]> =>
  (await sources('src/tools')).filter(file => !/\/(service|disk|tests)\//.test(file));
/* the names a module of the interface gives, from its export statements */
const given = (text: string): string[] =>
  [...text.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/export\s+(?:type\s+)?\{([^}]*)\}/g)].flatMap(m =>
    m[1]
      .split(',')
      .map(name =>
        name
          .trim()
          .replace(/^type\s+/, '')
          .replace(/^\w+\s+as\s+/, ''),
      )
      .filter(Boolean),
  );
/* the names a tool takes from the kit */
const taken = (text: string): string[] =>
  [
    ...text.matchAll(/(?:import|export)\s+(?:type\s+)?\{([^}]*)\}\s+from\s+'[./]+(?:client\/)?common\/tool\/kit'/g),
  ].flatMap(m =>
    m[1]
      .split(',')
      .map(name =>
        name
          .trim()
          .replace(/^type\s+/, '')
          .replace(/\s+as\s+\w+$/, ''),
      )
      .filter(Boolean),
  );
/* the groups of an interface of contract.ts that is made of groups, by name and the interface of each */
function groupsOf(contract: string, of: 'ToolHost' | 'ToolCapabilities'): [group: string, type: string][] {
  const text = contract.replace(/\/\*[\s\S]*?\*\//g, '');
  const body = (name: string): string =>
    /\{([\s\S]*?)\n\}/.exec(text.slice(text.indexOf(`export interface ${name} `)))![1];
  return [...body(of).matchAll(/readonly (\w+): (\w+);/g)].map(([, group, type]) => [group!, type!]);
}
/* what the page offers, as group.member: the core of ToolHost and the capabilities a tool asks for by name */
function offered(contract: string): string[] {
  const text = contract.replace(/\/\*[\s\S]*?\*\//g, '');
  const body = (name: string): string =>
    /\{([\s\S]*?)\n\}/.exec(text.slice(text.indexOf(`export interface ${name} `)))![1];
  return [...groupsOf(contract, 'ToolHost'), ...groupsOf(contract, 'ToolCapabilities')].flatMap(([group, type]) =>
    [...body(type).matchAll(/^ {2}(?:readonly )?(\w+)[(<:?]/gm)].map(m => `${group}.${m[1]}`),
  );
}
/* the capabilities a tool's folder asks for, by the folder */
async function capabilitiesByFolder(): Promise<Record<string, string[]>> {
  const found: Record<string, Set<string>> = {};
  for (const file of await toolSources()) {
    /* the folder of the tool: src/tools/<set>/<tool> */
    const folder = file.split('/').slice(0, 4).join('/');
    for (const m of (await readFile(file, 'utf8')).matchAll(/\bcapability\('(\w+)'\)/g))
      (found[folder] ??= new Set()).add(m[1]!);
  }
  return Object.fromEntries(
    Object.entries(found)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([folder, names]) => [folder, [...names].sort()]),
  );
}

test('every name of the kit is one a tool uses', async () => {
  const tools = await toolSources();
  const texts = await Promise.all(tools.map(file => readFile(file, 'utf8')));
  const names = given(await readFile('src/client/common/tool/kit.ts', 'utf8'));
  const used = new Set(texts.flatMap(taken));
  assert.ok(names.length > 0);
  assert.deepEqual(
    names.filter(name => !used.has(name)),
    [],
    'kit.ts gives names no tool uses',
  );
});

test('everything the host offers is something a tool asks for, and a tool asks the host for nothing it lacks', async () => {
  const tools = await toolSources();
  /* the kit's Leads and ItemIcon ask the host for the icon of an item, for the tools that draw them */
  const text = (
    await Promise.all([...tools, 'src/client/common/tool/leads.tsx'].map(file => readFile(file, 'utf8')))
  ).join('\n');
  const offers = offered(await readFile('src/client/common/tool/contract.ts', 'utf8'));
  assert.ok(offers.length > 40, String(offers.length));
  const asked = new Set([...text.matchAll(/\b(?:host|needs)\s*\.(\w+)\s*\.(\w+)/g)].map(m => `${m[1]}.${m[2]}`));
  assert.deepEqual(
    offers.filter(offer => !asked.has(offer)),
    [],
    'the host offers what no tool asks for',
  );
  assert.deepEqual(
    [...asked].filter(one => !offers.includes(one)),
    [],
    'tools ask what the contract does not name',
  );
});

/* The core of the contract is what tools in general use; what few tools use is a capability that a tool asks for by
   name, so that what a tool needs of the page besides the core shows in its own code and here (the second
   architecture review, recommendation 4). A tool that starts to need a capability changes this table with it. */
test('what a tool needs of the page besides the core it asks for by name, and which tool asks for which is known', async () => {
  const contract = await readFile('src/client/common/tool/contract.ts', 'utf8');
  const core = groupsOf(contract, 'ToolHost').map(([group]) => group);
  const capabilities = groupsOf(contract, 'ToolCapabilities').map(([group]) => group);
  assert.deepEqual(core, ['stores', 'window', 'open', 'items', 'catalogue', 'documents', 'tools', 'ui']);
  assert.deepEqual(capabilities, ['toolbox', 'edits', 'clipboard', 'accounts', 'collaborate', 'administration']);
  const tools = await toolSources();
  for (const file of tools) {
    const text = await readFile(file, 'utf8');
    for (const name of capabilities)
      assert.doesNotMatch(text, new RegExp(`\\bhost\\.${name}\\b`), `${file} asks the core for ${name}`);
    /* a tool names what changed of what it shows, never the parts of the page */
    assert.doesNotMatch(text, /\brepaint\(/, `${file} names parts of the page`);
  }
  assert.deepEqual(await capabilitiesByFolder(), {
    'src/tools/admin/admin-repository': ['administration'],
    'src/tools/admin/admin-user': ['accounts', 'administration'],
    'src/tools/adp/ai-prompt-queue': ['collaborate', 'edits'],
    'src/tools/adp/analysis-map': ['collaborate'],
    'src/tools/adp/data-entity': ['toolbox'],
    'src/tools/adp/data-geojson': ['collaborate'],
    'src/tools/adp/data-ontology': ['toolbox'],
    'src/tools/adp/data-schema': ['toolbox'],
    'src/tools/adp/document-html': ['collaborate'],
    'src/tools/adp/document-markdown': ['collaborate'],
    'src/tools/adp/knowledge-causal-loop': ['collaborate'],
    'src/tools/adp/knowledge-designer': ['collaborate'],
    'src/tools/adp/knowledge-mind-map': ['collaborate'],
    'src/tools/adp/knowledge-scribbles': ['clipboard', 'collaborate', 'edits', 'toolbox'],
    'src/tools/adp/web-page': ['toolbox'],
    'src/tools/github/github-spec-kit': ['collaborate'],
  });
});

/* The contract's vocabulary is its own: contract.ts and types.ts import nothing of src/client/common/ide/, which implements
   them (checks.mjs refuses it too). */
test('the contract imports nothing of the page', async () => {
  for (const file of ['src/client/common/tool/contract.ts', 'src/client/common/tool/types.ts'])
    assert.doesNotMatch(await readFile(file, 'utf8'), /from '\.\.\/ide\//, file);
});

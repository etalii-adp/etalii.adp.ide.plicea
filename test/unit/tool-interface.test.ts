/* The contract between the page and its tools (src/core/client/common/tool/): every name of the kit and everything the host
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
   contracts of the page (src/core/tools/<set>/client/, src/core/tools/client/) */
const toolSources = async (): Promise<string[]> =>
  (await sources('src/core/tools')).filter(file => !/\/(service|disk|tests)\//.test(file));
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
    /* the folder of the tool: src/core/tools/<set>/<tool> */
    const folder = file.split('/').slice(0, 5).join('/');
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
  const names = given(await readFile('src/core/client/common/tool/kit.ts', 'utf8'));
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
    await Promise.all([...tools, 'src/core/client/common/tool/leads.tsx'].map(file => readFile(file, 'utf8')))
  ).join('\n');
  const offers = offered(await readFile('src/core/client/common/tool/contract.ts', 'utf8'));
  assert.ok(offers.length > 40, String(offers.length));
  /* the core by its group, and a capability by the name the tool asks for it by */
  const asked = new Set(
    [...text.matchAll(/\bhost\s*\.(?:capability\('(\w+)'\)|(\w+))\s*\.(\w+)/g)].map(m => `${m[1] ?? m[2]}.${m[3]}`),
  );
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
  const contract = await readFile('src/core/client/common/tool/contract.ts', 'utf8');
  const core = groupsOf(contract, 'ToolHost').map(([group]) => group);
  const capabilities = groupsOf(contract, 'ToolCapabilities').map(([group]) => group);
  assert.deepEqual(core, ['stores', 'window', 'open', 'items', 'catalogue', 'documents', 'ui']);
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
    'src/core/tools/admin/admin-repository': ['administration'],
    'src/core/tools/admin/admin-user': ['accounts', 'administration'],
    'src/core/tools/adp/ai-prompt-queue': ['collaborate', 'edits'],
    'src/core/tools/adp/analysis-map': ['collaborate'],
    'src/core/tools/adp/data-entity': ['toolbox'],
    'src/core/tools/adp/data-geojson': ['collaborate'],
    'src/core/tools/adp/data-ontology': ['toolbox'],
    'src/core/tools/adp/data-schema': ['toolbox'],
    'src/core/tools/adp/document-html': ['collaborate'],
    'src/core/tools/adp/document-markdown': ['collaborate'],
    'src/core/tools/adp/knowledge-causal-loop': ['collaborate'],
    'src/core/tools/adp/knowledge-designer': ['collaborate'],
    'src/core/tools/adp/knowledge-mind-map': ['collaborate'],
    'src/core/tools/adp/knowledge-scribbles': ['clipboard', 'collaborate', 'edits', 'toolbox'],
    'src/core/tools/adp/web-page': ['toolbox'],
    'src/core/tools/designers/flow': ['toolbox'],
    'src/core/tools/github/github-spec-kit': ['collaborate'],
  });
});

/* The contract's vocabulary is its own: contract.ts and types.ts import nothing of src/core/client/common/ide/, which implements
   them (checks.mjs refuses it too). */
test('the contract imports nothing of the page', async () => {
  for (const file of ['src/core/client/common/tool/contract.ts', 'src/core/client/common/tool/types.ts'])
    assert.doesNotMatch(await readFile(file, 'utf8'), /from '\.\.\/ide\//, file);
});

/* The core of the contract serves every tool alike (etalii.adp spec 110, FR-026): a member that a single tool uses is
   one that means something to any tool and that one tool happens to use, and is listed here with why; a member that
   is meaningful to one tool alone is no member of the contract. A generic designer (src/core/tools/designers/) counts as
   every tool that is built from it. The capabilities are asked for by name, by the few tools that need them, and are
   not counted. */
const USED_BY_ONE: Record<string, string> = {
  'documents.unreadable': 'any tool that reads its document itself draws that it cannot read it',
  'items.everyItem': 'every item of the project, which any tool that looks across the project reads',
  'items.repositoryOf': 'the repository a link reads, for any tool that shows a link',
  'stores.act': 'the one way any tool carries out a command',
  'stores.add': 'adds an item of a kind under another, as any tool that makes items does',
  'stores.file': 'the text of a file beside the elements of a level, which any tool of a folder reads',
  'stores.saveFile': 'saves such a file, as any tool of a folder does',
  'stores.held': 'what is held of a document here, for any tool that shows what is still on its way',
  'stores.onArrive': 'calls back as documents arrive, for any tool that shows several',
  'stores.state': 'what is known of the file of a document, for any tool that shows it',
  'ui.closePopup': 'the popups of the page, which any tool opens',
  'ui.dialog': 'the dialogs of the page, which any tool opens',
  'ui.popup': 'the popups of the page, which any tool opens',
  'window.document': 'the item the document area shows, which any tool reads',
  'window.expand': 'shows an item expanded in the Explorer, for any tool that adds one',
  'window.setView': 'keeps how a plane was left, for any tool with a plane',
  'window.viewOf': 'how a plane was left, for any tool with a plane',
  'window.setting': 'the Settings of the tool of a kind, which any tool with settings reads',
  'window.shownAs': 'the way an item shows, which any tool that shows in several ways reads',
};
test('no member of the core of the contract is meaningful for one tool alone (FR-026)', async () => {
  const contract = await readFile('src/core/client/common/tool/contract.ts', 'utf8');
  const core = new Set(groupsOf(contract, 'ToolHost').map(([group]) => group));
  const files = await toolSources();
  const texts = new Map(await Promise.all(files.map(async file => [file, await readFile(file, 'utf8')] as const)));
  const folderOf = (file: string): string => file.split('/').slice(0, 5).join('/');
  /* the tools each generic designer is built into: the folders that import it */
  const builtInto = (designer: string): Set<string> =>
    new Set(
      [...texts]
        .filter(
          ([file, text]) =>
            !file.startsWith('src/core/tools/designers/') && text.includes(designer.slice('src/core/tools/'.length)),
        )
        .map(([file]) => folderOf(file)),
    );
  const users = new Map<string, Set<string>>();
  for (const [file, text] of texts) {
    const folder = folderOf(file);
    const by = folder.startsWith('src/core/tools/designers/') ? builtInto(folder) : new Set([folder]);
    for (const m of text.matchAll(/\bhost\s*\.(\w+)\s*\.(\w+)/g))
      if (core.has(m[1]!))
        for (const one of by)
          (users.get(`${m[1]}.${m[2]}`) ?? users.set(`${m[1]}.${m[2]}`, new Set()).get(`${m[1]}.${m[2]}`)!).add(one);
  }
  const byOne = [...users]
    .filter(([, of]) => of.size === 1)
    .map(([member]) => member)
    .sort();
  assert.deepEqual(
    byOne.filter(member => !(member in USED_BY_ONE)),
    [],
    'a member of the contract is used by one tool alone and not listed with why',
  );
  assert.deepEqual(
    Object.keys(USED_BY_ONE)
      .filter(member => !byOne.includes(member))
      .sort(),
    [],
    'a member listed as used by one tool is used by more, or by none',
  );
});

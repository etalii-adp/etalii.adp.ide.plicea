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
   contracts of the page (src/tools/<set>/client/, src/tools/_client/) */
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
    ...text.matchAll(
      /(?:import|export)\s+(?:type\s+)?\{([^}]*)\}\s+from\s+'[./]+(?:core\/)?(?:client\/)?common\/tool\/kit'/g,
    ),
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
  assert.deepEqual(core, ['shell', 'hierarchy', 'properties', 'problems', 'toolbox', 'collaboration', 'symbols']);
  assert.deepEqual(capabilities, ['accounts', 'administration']);
  const tools = await toolSources();
  for (const file of tools) {
    const text = await readFile(file, 'utf8');
    for (const name of capabilities)
      assert.doesNotMatch(text, new RegExp(`\\bhost\\.${name}\\b`), `${file} asks the core for ${name}`);
    /* a tool names what changed of what it shows, never the parts of the page */
    assert.doesNotMatch(text, /\brepaint\(/, `${file} names parts of the page`);
  }
  assert.deepEqual(await capabilitiesByFolder(), {
    'src/tools/adp-admin/admin-repository': ['administration'],
    'src/tools/adp-admin/admin-user': ['accounts', 'administration'],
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
   is meaningful to one tool alone is no member of the contract. A generic designer (src/tools/base/designers/) counts as
   every tool that is built from it. The faces of the Toolbox and of the collaboration, the Edit menu and the clipboard
   are what a few tools need, and are not counted, nor are the capabilities of the administration portal. */
const USED_BY_ONE: Record<string, string> = {
  'shell.unreadable': 'any tool that reads its document itself draws that it cannot read it',
  'hierarchy.everyItem': 'every item of the project, which any tool that looks across the project reads',
  'hierarchy.repositoryOf': 'the repository a link reads, for any tool that shows a link',
  'hierarchy.act': 'the one way any tool carries out a command',
  'hierarchy.add': 'adds an item of a kind under another, as any tool that makes items does',
  'hierarchy.file': 'the text of a file beside the elements of a level, which any tool of a folder reads',
  'hierarchy.saveFile': 'saves such a file, as any tool of a folder does',
  'hierarchy.held': 'what is held of a document here, for any tool that shows what is still on its way',
  'hierarchy.state': 'what is known of the file of a document, for any tool that shows it',
  'shell.closePopup': 'the popups of the page, which any tool opens',
  'shell.popup': 'the popups of the page, which any tool opens',
  'shell.document': 'the item the document area shows, which any tool reads',
  'hierarchy.expand': 'shows an item expanded in the Explorer, for any tool that adds one',
  'shell.setView': 'keeps how a plane was left, for any tool with a plane',
  'shell.viewOf': 'how a plane was left, for any tool with a plane',
  'shell.setting': 'the Settings of the tool of a kind, which any tool with settings reads',
  'shell.shownAs': 'the way an item shows, which any tool that shows in several ways reads',
};
test('no member of the core of the contract is meaningful for one tool alone (FR-026)', async () => {
  const contract = await readFile('src/core/client/common/tool/contract.ts', 'utf8');
  const core = new Set(
    groupsOf(contract, 'ToolHost')
      .map(([group]) => group)
      .filter(group => group !== 'toolbox' && group !== 'collaboration'),
  );
  const FEW = new Set(['shell.edits', 'shell.clipboard']);
  const files = await toolSources();
  const texts = new Map(await Promise.all(files.map(async file => [file, await readFile(file, 'utf8')] as const)));
  const folderOf = (file: string): string =>
    file
      .split('/')
      .slice(0, file.startsWith('src/tools/base/designers/') ? 5 : 4)
      .join('/');
  /* the tools each generic designer is built into: the folders that import it */
  const builtInto = (designer: string): Set<string> =>
    new Set(
      [...texts]
        .filter(
          ([file, text]) =>
            !file.startsWith('src/tools/base/designers/') && text.includes(designer.slice('src/tools/'.length)),
        )
        .map(([file]) => folderOf(file)),
    );
  const users = new Map<string, Set<string>>();
  for (const [file, text] of texts) {
    const folder = folderOf(file);
    const by = folder.startsWith('src/tools/base/designers/') ? builtInto(folder) : new Set([folder]);
    for (const m of text.matchAll(/\bhost\s*\.(\w+)\s*\.(\w+)/g))
      if (core.has(m[1]!) && !FEW.has(`${m[1]}.${m[2]}`))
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

/* Every tool reaches the IDE through its system tools (src/tools/system.ts, IDE_TOOLS): a member of ToolHost is a face
   of one of them (IDE_FACES), and a tool names in its needs each that it reaches, and none that it does not. What it
   reaches counts what the generic designers, the libraries of its set and the tools' shared client code it imports
   reach, what it imports of ide-symbols, and the kit's Leads and ItemIcon (an item's icon, host.symbols) and later
   (which draws the shell again); a tool that
   gives the agent functions (its service's agent) is reached by ide-agent. */
test('a tool names in its needs the IDE tools it reaches, and no other', async () => {
  const { IDE_FACES, IDE_TOOLS } = await import('../../src/tools/system');
  const contract = await readFile('src/core/client/common/tool/contract.ts', 'utf8');
  assert.deepEqual(
    groupsOf(contract, 'ToolHost')
      .map(([group]) => group)
      .filter(group => !(group in IDE_FACES)),
    [],
    'a member of ToolHost is a face of no IDE tool',
  );
  const IMPORT = /(?:from|import)\s+'(\.[^']+)'|import\(\s*'(\.[^']+)'\s*\)/g;
  const SHARED = /^src\/tools\/(base\/designers\/|[\w-]+\/_lib\/|_client\/)/;
  const SYMBOLS = 'src/tools/ide/ide-symbols/';
  const KIT = String.raw`from\s+'[./]+(?:core\/)?(?:client\/)?common\/tool\/kit'`;
  const resolve = async (from: string, named: string): Promise<string | undefined> => {
    const path = join(from, '..', named);
    for (const one of [path, path + '.ts', path + '.tsx', join(path, 'index.ts')])
      if (
        await readFile(one, 'utf8').then(
          () => true,
          () => false,
        )
      )
        return one;
    return undefined;
  };
  /* the IDE tools a tool's files reach, following them into what tools share */
  const reached = async (files: readonly string[]): Promise<Set<string>> => {
    const seen = new Set(files);
    const queue = [...files];
    const used = new Set<string>();
    while (queue.length) {
      const file = queue.pop()!;
      const text = await readFile(file, 'utf8');
      for (const m of text.matchAll(/\bhost\s*\.\s*(\w+)/g)) if (IDE_FACES[m[1]!]) used.add(IDE_FACES[m[1]!]!);
      if (new RegExp(String.raw`\b(Leads|ItemIcon)\b[^;]*` + KIT).test(text)) used.add(IDE_FACES.symbols!);
      if (new RegExp(String.raw`\blater\b[^;]*` + KIT).test(text)) used.add(IDE_FACES.shell!);
      /* a tool that gives the agent functions is reached by the IDE's agent */
      if (/\/service\/(tool|service)\.ts$/.test(file) && /\bconst tool = \{[^}]*\bagent\b[^}]*\}/.test(text))
        used.add('ide-agent');
      for (const m of text.matchAll(IMPORT)) {
        const to = await resolve(file, (m[1] ?? m[2])!);
        /* the symbols of the IDE a tool draws with are ide-symbols' own (its client/public.ts) */
        if (to?.startsWith(SYMBOLS)) used.add(IDE_FACES.symbols!);
        if (to && SHARED.test(to) && !seen.has(to)) {
          seen.add(to);
          queue.push(to);
        }
      }
    }
    return used;
  };
  /* what a tool says it needs: its kind.ts, or its tool.ts where it has no kind */
  const needsOf = async (folder: string): Promise<string[]> => {
    const said = await readFile(join(folder, 'kind.ts'), 'utf8').catch(() => readFile(join(folder, 'tool.ts'), 'utf8'));
    const list = /^export const needs = \[([^\]]*)\]/m.exec(said)?.[1] ?? '';
    return [...list.matchAll(/'([\w-]+)'/g)].map(m => m[1]!);
  };
  const byFolder = new Map<string, string[]>();
  for (const file of await toolSources()) {
    const [, , set, tool] = file.split('/');
    if (
      file.split('/').length < 5 ||
      set!.startsWith('_') ||
      (set === 'base' && tool === 'designers') ||
      /^(client|service|_|ide-)/.test(tool)
    )
      continue;
    const folder = file.split('/').slice(0, 4).join('/');
    (byFolder.get(folder) ?? byFolder.set(folder, []).get(folder)!).push(file);
  }
  assert.ok(byFolder.size > 40, String(byFolder.size));
  /* a tool's service says whether it gives the agent functions */
  for (const [folder, files] of byFolder)
    for (const name of ['service/tool.ts', 'service/service.ts'])
      if (
        await readFile(join(folder, name)).then(
          () => true,
          () => false,
        )
      )
        files.push(join(folder, name));
  const wrong: string[] = [];
  for (const [folder, files] of byFolder) {
    const uses = [...(await reached(files))].sort();
    const named = (await needsOf(folder)).filter(one => IDE_TOOLS.includes(one)).sort();
    if (uses.join() !== named.join())
      wrong.push(`${folder} reaches ${uses.join(', ') || 'none'}, needs ${named.join(', ') || 'none'}`);
  }
  assert.deepEqual(wrong, [], 'a tool does not name in its needs the IDE tools it reaches');
});

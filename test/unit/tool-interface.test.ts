/* The contract between the page and its tools (src/core/client/contract/, src/core/client/portal/tool/kit.ts): every name of the kit and everything the host
   offers is something a tool uses, so that it says what the tools need of the page and no more. */
import { nth, present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { USUAL_RANGE, needsIn, statementOf, versionOf } from '../../scripts/tool-needs.mjs';

async function sources(dir: string): Promise<string[]> {
  const found: string[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      found.push(...(await sources(path)));
    } else if (/\.tsx?$/.test(entry.name)) {
      found.push(path);
    }
  }
  return found;
}
/* the files of the tools that the page reads: of a tool's client/ folder and beside it */
const toolSources = async (): Promise<string[]> =>
  (await sources('src/tools')).filter(file => !/\/(service|disk|tests)\//.test(file));
/* the contracts of the page that the tools are read and shown through, which use the kit as the tools do */
const contractSources = async (): Promise<string[]> => [
  ...(await sources('src/core/platform/client')),
  ...(await sources('src/core/loader/client')),
];
/* the names a module of the interface gives, from its export statements */
/* library-designers offers the tools made of it one face on the pages (library-designers/client/public.ts), which
   says each of its parts from its folder: what a tool imports of it is the parts whose names it imports, by the folders
   the face takes them from. */
const DESIGNERS = 'src/tools/base/library-designers/0.0.1/';
const DESIGNERS_FACE = `${DESIGNERS}client/public.ts`;
const designersOf = async (): Promise<Map<string, string>> => {
  const face = await readFile(DESIGNERS_FACE, 'utf8');
  const by = new Map<string, string>();
  for (const m of face.matchAll(/export\s*\{([^}]*)\}\s*from\s*'\.\.\/([\w-]+)'/g)) {
    for (const name of present(m[1], 'm[1]')
      .split(',')
      .map(one => one.trim())
      .filter(Boolean)) {
      by.set(name, `${DESIGNERS}${m[2]}`);
    }
  }
  return by;
};
/* the folders of the parts of library-designers a file imports through that face */
const designersTakenIn = (text: string, designers: ReadonlyMap<string, string>): string[] =>
  [...text.matchAll(/import\s*\{([^}]*)\}\s*from\s*'[./]+base\/library-designers\/[\d.]+\/client\/public'/g)].flatMap(
    m =>
      present(m[1], 'm[1]')
        .split(',')
        .map(one => one.trim())
        .flatMap(name => (designers.has(name) ? [present(designers.get(name), 'designers.get(name)')] : [])),
  );
const given = (text: string): string[] =>
  [...text.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/export\s+(?:type\s+)?\{([^}]*)\}/g)].flatMap(m =>
    nth(m, 1)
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
      /(?:import|export)\s+(?:type\s+)?\{([^}]*)\}\s+from\s+'[./]+(?:core\/)?(?:client\/)?portal\/tool\/kit'/g,
    ),
  ].flatMap(m =>
    nth(m, 1)
      .split(',')
      .map(name =>
        name
          .trim()
          .replace(/^type\s+/, '')
          .replace(/\s+as\s+\w+$/, ''),
      )
      .filter(Boolean),
  );
/* the contract as one text: contract.ts and the parts of it beside it */
const contractText = async (): Promise<string> =>
  (
    await Promise.all(
      ['contract', 'host-shell', 'page-reach', 'page-parts'].map(part =>
        readFile(`src/core/client/contract/${part}.ts`, 'utf8'),
      ),
    )
  ).join('\n');

/* the groups of an interface of contract.ts that is made of groups, by name and the interface of each */
function groupsOf(contract: string, of: 'ToolHost'): Array<[group: string, type: string]> {
  const text = contract.replace(/\/\*[\s\S]*?\*\//g, '');
  const body = (name: string): string =>
    nth(present(/\{([\s\S]*?)\n\}/.exec(text.slice(text.indexOf(`export interface ${name} `))), 'the value'), 1);
  return [...body(of).matchAll(/readonly (\w+): (\w+);/g)].map(([, group, type]) => [
    present(group, 'group'),
    present(type, 'type'),
  ]);
}
/* what the page offers, as group.member: a face of each system tool of the IDE */
function offered(contract: string): string[] {
  const text = contract.replace(/\/\*[\s\S]*?\*\//g, '');
  const body = (name: string): string =>
    nth(present(/\{([\s\S]*?)\n\}/.exec(text.slice(text.indexOf(`export interface ${name} `))), 'the value'), 1);
  return groupsOf(contract, 'ToolHost').flatMap(([group, type]) =>
    [...body(type).matchAll(/^ {2}(?:readonly )?(\w+)[(<:?]/gm)].map(m => `${group}.${m[1]}`),
  );
}
/* the folders of the tools that reach the administration (ide-administration), which only the portal's own tools do */
async function administeringFolders(): Promise<string[]> {
  const found = new Set<string>();
  for (const file of await toolSources()) {
    if (/\bhost\s*\.\s*administration\b/.test(await readFile(file, 'utf8'))) {
      found.add(file.split('/').slice(0, 4).join('/'));
    }
  }
  return [...found].sort();
}

test('every name of the kit is one a tool uses', async () => {
  const tools = [...(await toolSources()), ...(await contractSources())];
  const texts = await Promise.all(tools.map(file => readFile(file, 'utf8')));
  const names = given(await readFile('src/core/client/portal/tool/kit.ts', 'utf8'));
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
    await Promise.all([...tools, 'src/core/client/portal/tool/leads.tsx'].map(file => readFile(file, 'utf8')))
  ).join('\n');
  const offers = offered(await contractText());
  assert.ok(offers.length > 40, String(offers.length));
  /* by the face and its member */
  const asked = new Set([...text.matchAll(/\bhost\s*\.(\w+)\s*\.(\w+)/g)].map(m => `${m[1]}.${m[2]}`));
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

/* What a tool reaches of the page is a face of a system tool of the IDE. The administration portal's own store and
   accounts are the administration's (ide-administration, etalii.adp spec 116, FR-001), which only the portal's own
   tools reach; a tool that starts to reach it changes this list with it. */
test('what a tool reaches of the page is a face of a system tool, and only the tools of the portal reach the administration', async () => {
  const contract = await contractText();
  const core = groupsOf(contract, 'ToolHost').map(([group]) => group);
  assert.deepEqual(core, [
    'shell',
    'hierarchy',
    'properties',
    'problems',
    'toolbox',
    'collaboration',
    'symbols',
    'settings',
    'administration',
    'links',
    'service',
    'debug',
  ]);
  for (const file of await toolSources())
  /* a tool names what changed of what it shows, never the parts of the page */
  {
    assert.doesNotMatch(await readFile(file, 'utf8'), /\brepaint\(/, `${file} names parts of the page`);
  }
  assert.deepEqual(await administeringFolders(), [
    'src/tools/adp-admin/admin-repository',
    'src/tools/adp-admin/admin-user',
  ]);
});

/* The contract's vocabulary is its own: contract.ts and types.ts import nothing of the page, which implements
   them (checks.mjs refuses it too). */
test('the contract imports nothing of the page', async () => {
  for (const file of ['contract', 'types', 'popups', 'statement'].map(name => `src/core/client/contract/${name}.ts`)) {
    assert.doesNotMatch(await readFile(file, 'utf8'), /from '\.\.\/(?!\.\.\/)/, file);
  }
});

/* The core of the contract serves every tool alike (etalii.adp spec 110, FR-026): a member that a single tool uses is
   one that means something to any tool and that one tool happens to use, and is listed here with why; a member that
   is meaningful to one tool alone is no member of the contract. A generic designer (src/tools/base/library-designers/0.0.1/) counts as
   every tool that is built from it. The faces of the Toolbox and of the collaboration, the Edit menu and the clipboard
   are what a few tools need, and are not counted, nor is the administration, which the portal's tools alone reach. */
const USED_BY_ONE: Record<string, string> = {
  'shell.unreadable': 'any tool that reads its document itself draws that it cannot read it',
  'hierarchy.repositoryOf': 'the repository a link reads, for any tool that shows a link',
  'hierarchy.setEntryKey':
    'sets a key the entry of an item carries in the .adp, for any tool whose kind declares such keys',
  'hierarchy.state': 'what is known of the file of a document, for any tool that shows it',
  'shell.animated': 'whether moving is animated, for any tool that shows the button that says so beside its zoom',
  'shell.animate': 'turns animated moving on or off, for any tool that shows that button beside its zoom',
  'hierarchy.add': 'adds an item to the project, for any tool that makes one',
  'symbols.pickIcon': 'picks an icon of Plicea for a part of a document, for any tool whose parts can have one',
  'shell.setView': 'keeps how a plane was left, for any tool with a plane',
  'shell.viewOf': 'how a plane was left, for any tool with a plane',
  'links.link': 'links items of several documents as one command, for any tool that makes an item as one that exists',
  'shell.higher': 'what leads a level higher, for any tool that draws the header of a canvas itself',
  'shell.shownAs': 'the way an item shows now, for any tool whose Toolbox or menus differ by it',
  'problems.checked': 'how far the check of the files of an item is, for any tool that has one (FolderChecks)',
  'problems.onChecked': 'tells of a change of that, for any tool that shows it',
  'problems.show': 'opens the Problems, for any tool that says how many it found',
  'debug.start': 'debugs a program through a connection to its debugger, for any tool that starts programs',
  'debug.debugging': 'whether a program is debugged now, for any tool that starts programs to be debugged',
};
test('no member of the core of the contract is meaningful for one tool alone (FR-026)', async () => {
  const contract = await contractText();
  const core = new Set(
    groupsOf(contract, 'ToolHost')
      .map(([group]) => group)
      .filter(group => group !== 'toolbox' && group !== 'collaboration' && group !== 'administration'),
  );
  const FEW = new Set(['shell.edits', 'shell.clipboard']);
  const files = await toolSources();
  const texts = new Map(await Promise.all(files.map(async file => [file, await readFile(file, 'utf8')] as const)));
  const folderOf = (file: string): string =>
    file
      .split('/')
      .slice(0, file.startsWith('src/tools/base/library-designers/0.0.1/') ? 6 : 5)
      .join('/');
  /* the tools each generic designer is built into: the folders that import it */
  const designers = await designersOf();
  const builtInto = (designer: string): Set<string> =>
    new Set(
      [...texts]
        .filter(
          ([file, text]) =>
            !file.startsWith(DESIGNERS) &&
            (text.includes(designer.slice('src/tools/'.length)) ||
              designersTakenIn(text, designers).includes(designer)),
        )
        .map(([file]) => folderOf(file)),
    );
  const users = new Map<string, Set<string>>();
  for (const [file, text] of texts) {
    const folder = folderOf(file);
    const by = folder.startsWith('src/tools/base/library-designers/0.0.1/') ? builtInto(folder) : new Set([folder]);
    for (const m of text.matchAll(/\bhost\s*\.(\w+)\s*\.(\w+)/g)) {
      if (core.has(present(m[1], 'm[1]')) && !FEW.has(`${m[1]}.${m[2]}`)) {
        for (const one of by) {
          (
            users.get(`${m[1]}.${m[2]}`) ??
            present(users.set(`${m[1]}.${m[2]}`, new Set()).get(`${m[1]}.${m[2]}`), 'the one asked of users')
          ).add(one);
        }
      }
    }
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

/* Every tool reaches the IDE through its system tools (src/core/loader/system.ts, IDE_TOOLS): a member of ToolHost is a face
   of one of them (IDE_FACES), and a tool names in its needs each that it reaches, and none that it does not. What it
   reaches counts what the generic designers and the tools' shared client code it imports
   reach, what it imports of ide-symbols, and the kit's Leads and ItemIcon (an item's icon, host.symbols), later
   (which draws the shell again), what lists what is wrong with a diagram (useDiagram, useFindings; host.problems) and
   the collaboration on an item (togetherOf); a tool that
   gives the agent functions (its service's agent) is reached by ide-agent. */
test('a tool names in its needs the IDE tools it reaches, and no other', async () => {
  const { IDE_FACES, IDE_TOOLS } = await import('../../src/core/loader/system');
  const contract = await contractText();
  assert.deepEqual(
    groupsOf(contract, 'ToolHost')
      .map(([group]) => group)
      .filter(group => !(group in IDE_FACES)),
    [],
    'a member of ToolHost is a face of no IDE tool',
  );
  const IMPORT = /(?:from|import)\s+'(\.[^']+)'|import\(\s*'(\.[^']+)'\s*\)/g;
  const SHARED = /^src\/tools\/(base\/library-designers\/|_client\/)/;
  const SYMBOLS = 'src/tools/ide/ide-symbols/0.0.1/';
  const KIT = String.raw`from\s+'[./]+(?:core\/)?(?:client\/)?portal\/tool\/kit'`;
  const resolve = async (from: string, named: string): Promise<string | undefined> => {
    const path = join(from, '..', named);
    for (const one of [path, path + '.ts', path + '.tsx', join(path, 'index.ts')]) {
      if (
        await readFile(one, 'utf8').then(
          () => true,
          () => false,
        )
      ) {
        return one;
      }
    }
    return undefined;
  };
  const designers = await designersOf();
  /* the IDE tools a tool's files reach, following them into what tools share */
  const reached = async (files: readonly string[]): Promise<Set<string>> => {
    const seen = new Set(files);
    const queue = [...files];
    const used = new Set<string>();
    while (queue.length) {
      const file = present(queue.pop(), 'queue.pop()');
      const text = await readFile(file, 'utf8');
      for (const m of text.matchAll(/\bhost\s*\.\s*(\w+)/g)) {
        if (IDE_FACES[present(m[1], 'm[1]')]) {
          used.add(present(IDE_FACES[present(m[1], 'm[1]')], 'IDE_FACES[m[1]!]'));
        }
      }
      /* a diagram lists what is wrong with it once it says what that is */
      const lists = new RegExp(String.raw`\buseDiagram\b[^;]*` + KIT).test(text) && /\bfindings: /.test(text);
      if (lists || new RegExp(String.raw`\buseFindings\b[^;]*` + KIT).test(text)) {
        used.add(present(IDE_FACES.problems, 'IDE_FACES.problems'));
      }
      if (new RegExp(String.raw`\btogetherOf\b[^;]*` + KIT).test(text)) {
        used.add(present(IDE_FACES.collaboration, 'IDE_FACES.collaboration'));
      }
      if (new RegExp(String.raw`\b(Leads|ItemIcon)\b[^;]*` + KIT).test(text)) {
        used.add(present(IDE_FACES.symbols, 'IDE_FACES.symbols'));
      }
      if (new RegExp(String.raw`\blater\b[^;]*` + KIT).test(text)) {
        used.add(present(IDE_FACES.shell, 'IDE_FACES.shell'));
      }
      /* a tool that gives the agent functions is reached by the IDE's agent */
      if (
        /\/service\/(tool|service)\.ts$/.test(file) &&
        /\bconst tool = \{[^}]*\b(agent|functions)\b[^}]*\}/.test(text)
      ) {
        used.add('ide-agent');
      }
      /* the parts of library-designers it takes through its face, each as its folder */
      for (const folder of designersTakenIn(text, designers)) {
        const to = await resolve(join(folder, 'x'), './index');
        if (to && !seen.has(to)) {
          seen.add(to);
          queue.push(to);
        }
      }
      for (const m of text.matchAll(IMPORT)) {
        const to = await resolve(file, present(m[1] ?? m[2], '(m[1] ?? m[2])'));
        if (to === DESIGNERS_FACE) {
          continue;
        }
        /* the symbols of the IDE a tool draws with are ide-symbols' own (its client/public.ts), and what it imports of
           another system tool of the IDE is that tool's (etalii.adp spec 116, parts C and D) */
        if (to?.startsWith(SYMBOLS)) {
          used.add(present(IDE_FACES.symbols, 'IDE_FACES.symbols'));
        }
        const ide = /^src\/tools\/ide\/(ide-[\w-]+)\//.exec(to ?? '')?.[1];
        if (ide && ide !== IDE_FACES.symbols) {
          used.add(ide);
        }
        if (to && SHARED.test(to) && !seen.has(to)) {
          seen.add(to);
          queue.push(to);
        }
      }
    }
    return used;
  };
  /* what a tool says it needs: its tool.ts */
  const needsOf = (folder: string): string[] => needsIn(statementOf(folder)).map(need => need.tool);
  const byFolder = new Map<string, string[]>();
  for (const file of await toolSources()) {
    /* a folder of tools in a set's folder (src/tools/external/github/) is read as a set of its own */
    const nested = file.startsWith('src/tools/external/github/');
    const [, , set = '', tool = ''] = nested ? ['', '', 'external/github', file.split('/')[4]] : file.split('/');
    if (
      file.split('/').length < 5 ||
      set.startsWith('_') ||
      (set === 'base' && tool === 'library-designers') ||
      /^(client|service|_|ide-)/.test(tool)
    ) {
      continue;
    }
    const folder = file
      .split('/')
      .slice(0, nested ? 6 : 5)
      .join('/');
    (
      byFolder.get(folder) ?? present(byFolder.set(folder, []).get(folder), 'byFolder.set(folder, []).get(folder)')
    ).push(file);
  }
  assert.ok(byFolder.size > 40, String(byFolder.size));
  /* a tool's service says whether it gives the agent functions */
  for (const [folder, files] of byFolder) {
    for (const name of ['service/tool.ts', 'service/service.ts']) {
      if (
        await readFile(join(folder, name)).then(
          () => true,
          () => false,
        )
      ) {
        files.push(join(folder, name));
      }
    }
  }
  const wrong: string[] = [];
  for (const [folder, files] of byFolder) {
    const uses = [...(await reached(files))];
    /* and a system tool of the IDE its backend imports the face of (etalii.adp spec 116, part D) */
    for (const file of (await sources(folder)).filter(one => /\/(service|disk)\//.test(one))) {
      const text = await readFile(file, 'utf8');
      /* a function a tool without a kind offers the agent reads the tool's settings and secrets (ide-settings) and asks
         the network (ide-io) through the host it is handed (src/core/platform/service/functions.ts) */
      if (/\bToolFunctionHost\b/.test(text)) {
        if (
          /\bhost\s*\.\s*(setting|secret)\b/.test(text) &&
          !uses.includes(present(IDE_FACES.settings, 'IDE_FACES.settings'))
        ) {
          uses.push(present(IDE_FACES.settings, 'IDE_FACES.settings'));
        }
        if (/\bhost\s*\.\s*ask\b/.test(text) && !uses.includes(present(IDE_FACES.service, 'IDE_FACES.service'))) {
          uses.push(present(IDE_FACES.service, 'IDE_FACES.service'));
        }
      }
      for (const m of text.matchAll(IMPORT)) {
        const ide = /^src\/tools\/ide\/(ide-[\w-]+)\//.exec(
          join(file, '..', present(m[1] ?? m[2], '(m[1] ?? m[2])')),
        )?.[1];
        if (ide && !uses.includes(ide)) {
          uses.push(ide);
        }
      }
    }
    uses.sort();
    const named = needsOf(folder)
      .filter(one => IDE_TOOLS.includes(one))
      .sort();
    if (uses.join() !== named.join()) {
      wrong.push(`${folder} reaches ${uses.join(', ') || 'none'}, needs ${named.join(', ') || 'none'}`);
    }
  }
  assert.deepEqual(wrong, [], 'a tool does not name in its needs the IDE tools it reaches');
});

/* The tools a tool depends on are what it uses (Peter, 2026-12-13): each need names a tool there is, with a range of
   semantic versions that holds one at least where the usual one is not meant, and none twice. A tool it imports the public face of (public.ts,
   client/public.ts, service/public.ts) it needs, and not optionally, as it cannot run without that code; a tool it needs
   and imports nothing of is optional. The IDE's agent and its collaboration are optional where they are only reached, as a
   tool runs without them, and needed where their public face is imported (etalii.adp spec 116, part C); the others it
   reaches are not. A tool that shares its documents (collaborate in its
   service.ts) works with collaborate, optionally, as it runs alone where nothing is shared. */
test('a tool needs the tools it imports and reaches, each in a range of versions, optional where it runs without them', async () => {
  const { IDE_TOOLS } = await import('../../src/core/loader/system');
  const { isRange } = await import('../../src/core/loader/loaded');
  const SETS = [
    'src/tools/adp-users',
    'src/tools/libraries',
    'src/tools/languages',
    'src/tools/external/github',
    'src/tools/external',
    'src/tools/adp-admin',
    'src/tools/base',
    'src/tools/ide',
  ];
  const folders = new Map<string, string>();
  for (const set of SETS) {
    for (const entry of await readdir(set, { withFileTypes: true })) {
      if (entry.isDirectory() && !entry.name.startsWith('_') && versionOf(join(set, entry.name))) {
        folders.set(
          entry.name,
          join(set, entry.name, present(versionOf(join(set, entry.name)), 'versionOf(join(set, entry.name))')),
        );
      }
    }
  }
  assert.ok(folders.size > 60, String(folders.size));
  const OPTIONAL_IDE = new Set(['ide-agent', 'ide-collaboration']);
  const IMPORT = /(?:from|import)\s+'(\.[^']+)'|import\(\s*'(\.[^']+)'\s*\)/g;
  const TOOL = /^src\/tools\/(external\/github|[\w-]+)\/([\w-]+)\//;
  const wrong: string[] = [];
  for (const [name, folder] of folders) {
    const needs = needsIn(statementOf(folder));
    if (statementOf(folder).includes(`range: '${USUAL_RANGE}'`)) {
      wrong.push(`${folder} says the usual range of versions, which a need that says none has`);
    }
    const imported = new Set<string>();
    for (const file of (await sources(folder)).filter(one => !one.includes('/tests/'))) {
      for (const m of (await readFile(file, 'utf8')).matchAll(IMPORT)) {
        const reached = join(file, '..', present(m[1] ?? m[2], '(m[1] ?? m[2])')) + '/';
        const to = TOOL.exec(reached);
        if (
          to &&
          !present(to[1], 'to[1]').startsWith('_') &&
          !present(to[2], 'to[2]').startsWith('_') &&
          to[2] !== name
        ) {
          imported.add(present(to[2], 'to[2]'));
        }
      }
    }
    const service = await readFile(join(folder, 'service', 'service.ts'), 'utf8').catch(() => '');
    const shares = name !== 'collaborate' && /\bconst tool = \{[^}]*\bcollaborate\b[^}]*\}/.test(service);
    const seen = new Set<string>();
    for (const need of needs) {
      const at = `${folder} needs ${need.tool}`;
      if (seen.has(need.tool)) {
        wrong.push(`${at} twice`);
      }
      seen.add(need.tool);
      if (!folders.has(need.tool)) {
        wrong.push(`${at}, which is no tool`);
      }
      if (!isRange(need.range)) {
        wrong.push(`${at} at ${need.range}, which is no npm semantic version range`);
      }
      if (imported.has(need.tool) && need.optional) {
        wrong.push(`${at} optionally, and imports it`);
      }
      if (
        IDE_TOOLS.includes(need.tool) &&
        (OPTIONAL_IDE.has(need.tool) && !imported.has(need.tool)) !== !!need.optional
      ) {
        wrong.push(`${at} ${need.optional ? 'optionally' : 'and cannot run without it'}`);
      }
      if (need.tool === 'collaborate' && !(shares && need.optional)) {
        wrong.push(`${at}, ${shares ? 'and runs without it: it is optional' : 'and shares no document'}`);
      }
      if (!IDE_TOOLS.includes(need.tool) && need.tool !== 'collaborate' && !need.optional && !imported.has(need.tool)) {
        wrong.push(`${at} and imports nothing of it: it is optional`);
      }
    }
    for (const one of imported) {
      if (!seen.has(one)) {
        wrong.push(`${folder} imports ${one} and does not need it`);
      }
    }
    if (shares && !seen.has('collaborate')) {
      wrong.push(`${folder} shares its documents and does not name collaborate`);
    }
  }
  assert.deepEqual(wrong, [], 'what a tool needs is not what it uses');
});

/* A library is what tools share, so it is taken away last: it needs no tool a person adds to a project, and a person who
   takes such a tool away loses that tool alone. Nor do the tools that cannot run without each other go round: one that
   needs another is loaded after it. */
test('a library needs no tool of a user, and what tools cannot run without does not go round', async () => {
  const USERS = ['src/tools/adp-users', 'src/tools/external', 'src/tools/external/github'];
  const SHARED = ['src/tools/libraries', 'src/tools/languages', 'src/tools/base', 'src/tools/ide'];
  const required = new Map<string, string[]>();
  const users = new Set<string>();
  const libraries = new Set<string>();
  for (const set of [...USERS, ...SHARED]) {
    for (const entry of await readdir(set, { withFileTypes: true })) {
      const folder = join(set, entry.name);
      const version = entry.isDirectory() ? versionOf(folder) : undefined;
      if (!version) {
        continue;
      }
      const needs = needsIn(statementOf(join(folder, version)));
      required.set(
        entry.name,
        needs.filter(need => !need.optional).map(need => need.tool),
      );
      if (USERS.includes(set)) {
        users.add(entry.name);
      }
      if (set === 'src/tools/libraries') {
        libraries.add(entry.name);
      }
    }
  }
  const wrong = [...libraries].flatMap(library =>
    present(required.get(library), library)
      .filter(need => users.has(need))
      .map(need => `${library} needs ${need}: what they share is a library of its own`),
  );
  /* what is on the way from a tool, to find one that leads back to itself */
  const done = new Set<string>();
  const follow = (tool: string, way: readonly string[]): void => {
    if (way.includes(tool)) {
      wrong.push(`${[...way.slice(way.indexOf(tool)), tool].join(' needs ')}`);
      return;
    }
    if (done.has(tool)) {
      return;
    }
    for (const need of required.get(tool) ?? []) {
      follow(need, [...way, tool]);
    }
    done.add(tool);
  };
  for (const tool of required.keys()) {
    follow(tool, []);
  }
  assert.ok(libraries.size > 20 && users.size > 60);
  assert.deepEqual(wrong, []);
});

/* The checks of the build: they find a page that reaches past the storage, and they leave the storage itself alone. */
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readdir } from 'node:fs/promises';
import { test } from 'node:test';
import {
  checkBoundary,
  copiesIn,
  declarationsIn,
  exampleNames,
  findingsIn,
  kindNamesIn,
  layersIn,
  cyclesIn,
  twoWayIn,
  toolSideIn,
  sharedFoldersIn,
  outsideToolsIn,
  editsIn,
  generatedIn,
} from '../../scripts/checks.mjs';
import { foldersIn, MOST_FILES } from '../../scripts/checks-folders.mjs';
import { spelledHere, spellingIn } from '../../scripts/checks-spelling.mjs';
import { goneIn, placesOf } from '../../scripts/checks-paths.mjs';
import { keysIn } from '../../scripts/checks-keys.mjs';
import { lazyIn } from '../../scripts/checks-lazy.mjs';
import { testsIn } from '../../scripts/checks-tests.mjs';
import { BACKENDS, MADE_BY_PAGES } from '../../src/core/service/backends';
import { leading, nth } from '../../src/core/platform/present';

const find = (file: string, text: string, names: string[] = []): string[] => findingsIn(file, text, names);

test('what a browser keeps and every way to a network belong to the storage', () => {
  for (const use of [
    'localStorage.getItem("a")',
    'sessionStorage.x = 1',
    'indexedDB.open("a")',
    'new WebSocket(url)',
    'new BroadcastChannel("a")',
    'await fetch("/a")',
    'navigator.locks.request("a", run)',
    'new XMLHttpRequest()',
  ]) {
    assert.equal(find('src/core/client/ide/part.ts', `const a = 1;\n${use};`).length, 1, use);
    assert.match(
      nth(find('src/core/client/ide/part.ts', `const a = 1;\n${use};`), 0),
      /^src\/core\/client\/ide\/part\.ts:2: /,
    );
  }
  for (const use of ['new BroadcastChannel("a")', 'navigator.locks.request("a", run)']) {
    assert.equal(find('src/core/service/backends/browser/index.ts', use).length, 0, use + ' inside the storage');
  }
  assert.equal(
    find('src/core/client/ide/git.ts', 'void act(project.git.fetch());').length,
    0,
    'a command that happens to be called fetch is none of them',
  );
  assert.equal(
    find('src/core/client/ide/part.ts', '/* nothing here uses localStorage */ const a = 1;').length,
    0,
    'a comment is not a use',
  );
});

test('the core reaches the files, the network and what a browser keeps through one module each', () => {
  const inCore = 'src/core/service/workspace/part.ts';
  for (const [use, way] of [
    ["import { readFile } from 'node:fs/promises';", 'files'],
    ["import { existsSync } from 'node:fs';", 'files'],
    ['const a = await fetch(address);', 'network'],
    ['const a = new WebSocket(address);', 'network'],
    ['const a = localStorage;', 'browser-kept'],
    ['const a = indexedDB.open("a");', 'browser-kept'],
  ] as const) {
    const said = find(inCore, use);
    assert.equal(said.length, 1, use);
    assert.match(nth(said, 0), new RegExp(`through src/core/${way}\\.ts alone`));
    assert.deepEqual(find(`src/core/${way}.ts`, use), [], `${use} in its own module`);
  }
  for (const own of [
    "import { fetch } from '../git/update';\nawait fetch(root);",
    '  private async fetch(root: string): Promise<void> {}',
    'const fetch = (): Promise<void> => git.fetch(root);\nawait fetch();',
    'void this.fetch(key);',
    "const area = (name: 'sessionStorage' | 'localStorage') => name;",
  ]) {
    assert.deepEqual(find(inCore, own), [], own);
  }
  assert.match(
    nth(find('src/core/client/ide/part.ts', "import { requested } from '../../network';"), 0),
    /pages read through storage/,
  );
});

test('a page imports the stores, what is kept in this browser and the making of ids, and nothing behind them', () => {
  for (const open of ['../../storage', '../../storage/local', '../../storage/ids', '../../../storage/index']) {
    assert.equal(find('src/core/client/ide/part.ts', `import { a } from '${open}';`).length, 0, open);
  }
  for (const shut of [
    '../../storage/backends',
    '../../service/example',
    '../../storage/gen/adp/storage/v1/git_pb',
    '../../storage/stores/repository/git',
    '../../storage/link',
    '../../storage/backend',
  ]) {
    assert.equal(find('src/core/client/ide/part.ts', `import { a } from '${shut}';`).length, 1, shut);
  }
  assert.equal(
    find('src/core/storage/stores/repository/git.ts', `import { a } from '../../gen/adp/storage/v1/git_pb';`).length,
    0,
  );
});

test('the form of a project on disk imports its own modules, the rules, the ids and the reader of YAML, and nothing else', () => {
  const file = 'src/core/disk/level.ts';
  for (const open of ['./errors', './root-files', '../storage/rules', '../storage/ids', 'yaml']) {
    assert.equal(find(file, `import { a } from '${open}';`).length, 0, open);
  }
  assert.equal(find(file, "import type { Read } from './settings';").length, 0);
  /* the shape of a document that the form itself keeps is read as a type, on one line or on several, and as no more */
  assert.equal(find(file, "import type { TableRow } from '../storage/documents';").length, 0);
  assert.equal(find(file, "import type {\n  TableRow,\n  TableView,\n} from '../storage/documents';").length, 0);
  assert.equal(find(file, "import { TableRow } from '../storage/documents';").length, 1);
  assert.equal(find(file, "import { type TableRow } from '../storage/documents';").length, 1);
  assert.equal(find(file, "import type { Item } from '../storage/backend';").length, 1);
  assert.match(
    nth(
      find(file, "import type { TableRow } from '../storage/documents';\nimport { readFileSync } from 'node:fs';"),
      0,
    ),
    /^src\/core\/disk\/level\.ts:2: .* imports node:fs/,
  );
  for (const shut of [
    'node:fs',
    'node:path',
    'fs',
    '../service/making/project',
    '../storage/gen/adp/storage/v1/solution_pb',
    '../storage/stores/solution',
    '../client/ide/model',
    '../storage/local',
    'preact',
    './deeper/module',
  ]) {
    assert.equal(find(file, `const a = 1;\nimport { a } from '${shut}';`).length, 1, shut);
  }
  assert.match(
    nth(find(file, "const a = 1;\nimport { readFileSync } from 'node:fs';"), 0),
    /^src\/core\/disk\/level\.ts:2: .* imports node:fs/,
  );
  assert.equal(find(file, "const fs = await import('node:fs');").length, 1, 'an import that is made when it runs');
  assert.equal(find(file, "import 'node:process';").length, 1, 'an import for what it does');
  /* the rule is of that folder alone */
  assert.equal(
    find('src/core/service/backends/wire/server/files.ts', "import { a } from '../../../../disk/settings';").length,
    0,
  );
});

test('a name of the example data is found outside its YAML files, as a whole name only', () => {
  const names = ['Atlas Platform', 'Card grid'];
  assert.equal(find('src/core/client/ide/part.ts', 'const a = "Atlas Platform";', names).length, 1);
  assert.equal(find('src/core/client/ide/index.html', '<title>Atlas Platform</title>', names).length, 1);
  assert.equal(
    find('src/core/client/ide/part.ts', 'const a = "Atlas Platforms"; const b = "Card grid-like";', names).length,
    0,
  );
  assert.equal(
    find('src/core/service/example/kept.ts', 'const a = "Atlas Platform";', names).length,
    1,
    'the code beside the YAML files names none of it either',
  );
  assert.equal(
    find('src/core/service/example/gen/parts.ts', 'const a = "Atlas Platform";', names).length,
    0,
    'what the build writes from the YAML files',
  );
});

test('the names of the example data are those of its projects, its people and the items of its examples', async () => {
  const names = await exampleNames();
  for (const name of [
    /* a project and a person of the YAML files */
    'Atlas Platform',
    'Field Service App',
    'Priya Nair',
    /* an item that is a folder, by the .adp of that folder, in the example that opens, in the other one and in one
       that is linked */
    'Meter readings to Bronze',
    'Smart Charging Strategy',
    /* an item that is a file, by its entry in the .adp of the folder it is in */
    'Peak load by feeder',
  ]) {
    assert.ok(names.includes(name), `${name} is not held to the example data`);
  }
  /* a name of one word says nothing about where it came from, and a file that is entered as a file is no name */
  assert.ok(names.every(name => /\s/.test(name)));
  assert.ok(names.length > 120, 'fewer names are held to the example data than were');
});

test('one module of the form on disk reads HTML with a parser, and no page imports it', () => {
  const reader = 'src/tools/adp-users/web-page/disk/html.ts';
  const page = 'src/tools/adp-users/web-page/disk/disk.ts';
  /* the parser is that module's alone */
  assert.equal(find(reader, "import { parse, type ParserError } from 'parse5';").length, 0);
  assert.equal(find(reader, "import type { HtmlSection } from './disk';").length, 0);
  assert.equal(find(reader, "import { readFileSync } from 'node:fs';").length, 1);
  assert.match(
    nth(find(page, "const a = 1;\nimport { parse } from 'parse5';"), 0),
    /^src\/tools\/adp-users\/web-page\/disk\/disk\.ts:2: the form of a project on disk imports parse5/,
  );
  assert.equal(find('src/core/service/backends/wire/server/files.ts', "import { parse } from 'parse5';").length, 0);
  /* and whatever a page is built of does not import the module, as what it is, as a type or when it runs */
  for (const [file, named] of [
    [page, './html'],
    ['src/core/disk/project.ts', '../../tools/adp-users/web-page/disk/html.ts'],
    ['src/core/service/backends/wire/server/files.ts', '../../../../../tools/adp-users/web-page/disk/html'],
    ['src/core/storage/stores/content.ts', '../../../tools/adp-users/web-page/disk/html'],
    ['src/tools/adp-users/web-page/client/view.ts', '../disk/html'],
  ] as const) {
    assert.ok(
      find(file, `const a = 1;\nimport { readPageHtml } from '${named}';`).some(finding =>
        /:2: a page imports .*\/html.*, which reads HTML with a parser for Node; no page holds it$/.test(finding),
      ),
      file,
    );
    assert.ok(find(file, `import type { HtmlRead } from '${named}';`).length >= 1, 'a type of ' + named);
    assert.ok(find(file, `const read = await import('${named}');`).length >= 1, 'when it runs, ' + named);
  }
  /* what hands the readers on to the program reads them through the set its entry point gives it (src/core/loader/set.ts) */
  assert.equal(
    find('src/core/loader/readers.ts', "import { readPageHtml } from './adp-users/web-page/disk/html';").length,
    0,
  );
});

test('only a module that gives an entry point its tools imports what is made of their folders', () => {
  const refused = "which is made of the tools' folders; the shared code reads the sets it is given";
  /* the program's project, the page's storage, a backend, the shell and a tool import none of it, as what it is */
  for (const [file, named] of [
    ['src/core/service/workspace/project.ts', 'plicea:tools'],
    ['src/core/platform/service/sharing.ts', 'plicea:tools'],
    ['src/core/service/backends/wire/server/files.ts', 'plicea:lent/service'],
    ['src/core/client/portal/ide/window/shell.ts', 'plicea:page-tools'],
    ['src/tools/adp-users/knowledge-mind-map/client/client.ts', 'plicea:lent/client'],
  ] as const) {
    assert.ok(
      find(file, `const a = 1;\nimport { X } from '${named}';`).some(
        f => f.startsWith(`${file}:2:`) && f.includes(refused),
      ),
      file,
    );
  }
  /* a type is no import of it */
  assert.ok(
    !find('src/core/storage/index.ts', "import type { X } from 'plicea:tools';").some(f => f.includes(refused)),
  );
  /* the modules that give an entry point its tools do */
  for (const [file, named] of [
    ['src/core/service/workspace/tools/tools-given.ts', 'plicea:tools'],
    ['src/core/service/workspace/tools/tools-packaged.ts', 'plicea:lent/serve'],
    ['src/core/client/portal/page-tools-given.ts', 'plicea:lent/client'],
    ['src/core/client/collaborate/tools-given.ts', 'plicea:lent/service-later'],
  ] as const) {
    assert.ok(!find(file, `import { X } from '${named}';`).some(f => f.includes(refused)), file);
  }
});

test('no file of the tools is generated: what is made of their folders is made while a bundle is made', () => {
  const refused = 'no file of the tools is generated';
  for (const file of [
    'src/tools/adp-users/tools-kinds.generated.ts',
    'src/tools/adp-users/_service/tools-set.generated.ts',
    'src/tools/_client/tools-modules.generated.ts',
    'src/tools/adp-users/knowledge-mind-map/client/views.generated.tsx',
    'test/support/tools/tools-statements.generated.ts',
  ]) {
    assert.ok(
      generatedIn([file]).some(f => f.startsWith(`${file}:`) && f.includes(refused)),
      file,
    );
  }
  /* the contract's generated code and the example data's are no tool's */
  assert.deepEqual(
    generatedIn([
      'src/core/storage/gen/adp/storage/v1/envelope_pb.ts',
      'src/tools/adp-users/knowledge-mind-map/tool.ts',
    ]),
    [],
  );
});

test('a tool provides the form of its documents in the disk folder of its backend folder, which is of the form', () => {
  const form = 'src/tools/adp-users/knowledge-scribbles/disk/disk.ts';
  /* it imports the modules of the form, the contract it implements and the shapes of the documents */
  assert.equal(find(form, "import { identityOf } from '../../../../core/disk/identity';").length, 0);
  assert.equal(find(form, "import type { DiskForm } from '../../../../core/platform/disk';").length, 0);
  assert.equal(find(form, "import type { ScribblesDocument } from '../../../../core/storage/documents';").length, 0);
  assert.equal(find(form, "import { parseDocument } from 'yaml';").length, 0);
  /* and, as every module of the form, neither Node nor a page nor a backend */
  for (const named of [
    'node:fs',
    '../../../../core/service/backends/wire/server/files',
    '../../../../core/client/portal/ide/state',
  ]) {
    assert.ok(
      find(form, `import { x } from '${named}';`).some(finding =>
        finding.includes('the form of a project on disk imports'),
      ),
      named,
    );
  }
  /* a module of a tool's service/ folder is not held to the form */
  assert.equal(
    find('src/tools/adp-users/knowledge-scribbles/service/collaborate/collaborate.ts', "import { x } from 'node:fs';")
      .length,
    0,
  );
});

test('a call of the storage contract is answered by the program alone', () => {
  const answered = (file: string) =>
    find(file, 'server.on(Solution.method.rename, request => rename(request));').filter(found =>
      found.includes('one server answers the storage contract'),
    );
  for (const file of [
    'src/core/service/backends/slow/index.ts',
    'src/core/service/backends/guest/wire.ts',
    'src/core/service/calls/core.ts',
    'src/core/client/worker/online.ts',
    'src/core/client/ide/part.ts',
  ]) {
    assert.equal(answered(file).length, 1, file);
  }
  /* the program's stores, its example parts and its Git store answer */
  for (const file of [
    'src/core/service/workspace/stores/solution.ts',
    'src/core/service/workspace/example/agent.ts',
    'src/tools/base/git-storage/service/branches.ts',
  ]) {
    assert.equal(answered(file).length, 0, file);
  }
});

test('no page imports from the program, wherever the page is and however it imports', () => {
  for (const [file, named] of [
    ['src/core/client/ide/part.ts', '../../service/workspace/accounts'],
    ['src/core/client/login/login.ts', '../../service/workspace/stores/identity'],
    ['src/core/service/backends/workspace/index.ts', '../../workspace/service'],
    ['src/core/storage/stores/identity.ts', '../../service/workspace'],
  ] as const) {
    const ofProgram = (text: string) => find(file, text).filter(found => found.includes("which is the program's"));
    assert.equal(ofProgram(`import { a } from '${named}';`).length, 1, named);
    assert.equal(ofProgram(`import type { A } from '${named}';`).length, 1, 'a type of ' + named);
    assert.match(nth(ofProgram(`const a = 1;\nconst b = await import('${named}');`), 0), /:2: a page imports /);
  }
  /* the backend of the same name is the page's own side of it */
  assert.equal(find('src/core/service/backends/index.ts', "import { workspace } from './workspace';").length, 0);
  assert.equal(find('src/core/storage/index.ts', "import { a } from './backends/workspace/index';").length, 0);
  /* the program is no page: its own files import each other */
  assert.equal(find('src/core/service/workspace/service.ts', "import { a } from './stores/identity';").length, 0);
});

test('a script draws through its template, and a template holds no state', () => {
  for (const use of ['d.innerHTML = text;', 'd.outerHTML = text;', "d.insertAdjacentHTML('beforeend', text);"]) {
    assert.equal(find('src/core/client/ide/part.ts', use).length, 1, use);
    assert.equal(find('src/core/service/backends/browser/index.ts', use).length, 0, use + ' inside the storage');
  }
  assert.equal(
    find('src/core/client/ide/part.tsx', 'const a = <div dangerouslySetInnerHTML={{ __html: lines }} />;').length,
    0,
    'a template hands an element what is kept as HTML',
  );
  for (const held of ['./state', './storage', './open']) {
    assert.equal(find('src/core/client/ide/part.tsx', `import { a } from '${held}';`).length, 1, held);
    assert.equal(
      find('src/core/client/ide/part.tsx', `import type { A } from '${held}';`).length,
      0,
      'a type of ' + held,
    );
    assert.equal(find('src/core/client/ide/part.ts', `import { a } from '${held}';`).length, 0, held + ' in a script');
  }
  for (const read of ['./model', './kinds', '../portal/dom', './part.tsx']) {
    assert.equal(find('src/core/client/ide/part.tsx', `import { a } from '${read}';`).length, 0, read);
  }
});

test('the administration portal imports no page of the user portal: what both use is in a folder both read', () => {
  for (const from of ['../ide/main', '../projects/projects', '../login/login', '../wizard/wizard', '../../ide/part']) {
    assert.match(
      nth(
        find(
          from.startsWith('../../') ? 'src/core/client/admin/tools/part.ts' : 'src/core/client/admin/part.ts',
          `import { a } from '${from}';`,
        ),
        0,
      ),
      /^src\/core\/client\/admin\/(tools\/)?part\.ts:1: the administration portal imports .* of the user portal/,
      from,
    );
  }
  for (const from of ['../portal/ide/window/shell', '../portal/dom', '../../storage', '../tools/kind']) {
    assert.equal(find('src/core/client/admin/part.ts', `import { a } from '${from}';`).length, 0, from);
  }
  assert.equal(
    find('src/core/client/ide/main.ts', "import { a } from '../projects/part';").length,
    0,
    'a page of the user portal',
  );
});

test('no file of the administration portal is a copy of a file of the user portal', () => {
  const text = 'export const part = (a: number): number => {\n  return a + 1;\n};\n'.repeat(4);
  const copy = '/* the same, said for the administration portal */\n' + text.replaceAll('\n', '\n\n');
  assert.deepEqual(copiesIn({ 'src/core/client/ide/part.ts': text, 'src/core/client/admin/part.ts': copy }), [
    'src/core/client/admin/part.ts: the text of src/core/client/ide/part.ts, comments aside; what both portals use is in a folder both read (src/core/client/portal/)',
  ]);
  assert.deepEqual(
    copiesIn({ 'src/core/client/ide/part.ts': text, 'src/core/client/admin/part.ts': text + 'export const b = 2;\n' }),
    [],
  );
  assert.deepEqual(
    copiesIn({ 'src/core/client/ide/part.ts': text, 'src/core/client/login/part.ts': text }),
    [],
    'two of the user portal',
  );
  /* a file that says next to nothing is the same as another by chance */
  assert.deepEqual(
    copiesIn({ 'src/core/client/ide/a.css': '.a {\n}\n', 'src/core/client/admin/a.css': '.a {\n}\n' }),
    [],
  );
});

test('a tool reaches the page through the contract alone: the host it is handed, kit and contract', () => {
  const view = 'src/tools/adp-users/data-entity/client/view.ts';
  for (const open of [
    '../../../../core/client/portal/tool/kit',
    '../../../../core/client/contract/contract',
    '../../../../core/platform/kind',
    './view.tsx',
    '../../data-ontology/public',
    'preact',
  ]) {
    assert.equal(find(view, `import { a } from '${open}';`).length, 0, open);
  }
  for (const shut of [
    '../../../../core/client/portal/ide/state',
    '../../../../core/client/portal/ide/tools/tool-parts',
    '../../../../core/client/portal/ide/types',
    '../../../../core/client/portal/dom',
    '../../../../core/client/portal/dialogs/popups',
    '../../../../core/client/portal/tool/parts',
    '../../../../core/storage',
    '../../../../core/storage/rules',
  ]) {
    assert.match(
      find(view, `import { a } from '${shut}';`)[0] ?? '',
      /a tool imports .*; a tool reaches the page through the host it is handed, and src\/core\/client\/portal\/tool\/kit and src\/core\/client\/contract\//,
      shut,
    );
  }
  assert.equal(
    find(view, "export { formTool as view } from '../../../../core/client/portal/ide/tools/form';").length,
    1,
  );
  assert.equal(
    find(view, "import type { Item } from '../../../../core/client/portal/ide/types';").length,
    1,
    'types as well',
  );
  assert.equal(
    find(
      'src/tools/adp-admin/admin-user/client/properties.ts',
      "import { lockOut } from '../../../../core/client/admin/actions';",
    ).length,
    1,
    'the page of a tool set as well',
  );
});

test('the page reaches a tool through the sets it is given and the tools it loads alone', () => {
  for (const contract of ['../../loader/client/page-tools', '../../platform/client/language', '../../loader/set']) {
    assert.equal(find('src/core/client/ide/main.ts', `import { a } from '${contract}';`).length, 0, contract);
  }
  for (const tool of [
    '../../../../tools/adp-admin/admin-user/client/view',
    '../../../../tools/adp-users/data-entity/document',
  ]) {
    assert.match(
      find('src/core/client/portal/ide/part.ts', `import { a } from '${tool}';`)[0] ?? '',
      /the page imports .*, a file of a tool; the page reaches a tool through the sets it is given/,
      tool,
    );
  }
  assert.equal(
    find('src/core/client/admin/main.ts', "import { a } from '../../../tools/adp-admin/admin-repository/client/facts';")
      .length,
    1,
  );
  assert.equal(find('src/core/client/admin/main.ts', "import { a } from '../../loader/client/page-views';").length, 0);
});

test('what the tool side of the contract imports, to the end, holds nothing of the window', () => {
  const texts: Record<string, string> = {
    'src/core/client/contract/contract.ts': "import type {\n  Item,\n} from '../portal/ide/types';\n",
    'src/core/client/portal/tool/kit.ts': "export { a } from './parts';\nexport type { B } from '../ide/state';\n",
    'src/core/client/portal/tool/parts.ts': "import { $ } from '../dom';\n",
    'src/core/client/portal/dom.ts': '',
    'src/core/client/portal/ide/types.ts': "import type { Done } from '../../../storage';\n",
    'src/core/client/portal/ide/state.ts': '',
    'src/core/client/portal/ide/model.ts': '',
  };
  assert.deepEqual(toolSideIn(texts), [], 'types reach no module, over as many lines as they take');
  texts['src/core/client/portal/dom.ts'] = "import { state } from './ide/state';\n";
  assert.deepEqual(toolSideIn(texts).length, 2, 'kit and parts reach the state through dom');
  assert.match(
    nth(toolSideIn(texts), 0),
    /src\/core\/client\/portal\/tool\/kit\.ts > src\/core\/client\/portal\/tool\/parts\.ts > src\/core\/client\/portal\/dom\.ts > src\/core\/client\/portal\/ide\/state\.ts/,
  );
  texts['src/core/client/portal/dom.ts'] = '';
  texts['src/core/client/contract/contract.ts'] = "import { byId } from '../portal/ide/model';\n";
  assert.match(
    nth(toolSideIn(texts), 0),
    /^src\/core\/client\/contract\/contract\.ts: imports \.\.\/portal\/ide\/model; it imports types alone/,
  );
});

test('what a tool does behind the storage, in its format or on a disk reaches nothing of its pages', () => {
  const tool = 'src/tools/adp-users/x/';
  const allowed = {
    [tool + 'service/agent/agent.ts']: "import { add } from '../../format/operations';\n",
    [tool + 'format/operations.ts']: "import type { Doc } from '../document';\n",
    [tool + 'client/opened.tsx']: "import { add } from '../format/operations';\nimport { a } from './kept';\n",
    [tool + 'tool.ts']: "import { kind } from './client/kind';\n",
  };
  assert.deepEqual(editsIn(allowed), []);
  const refused = editsIn({
    [tool + 'service/agent/agent.ts']: "import { add } from '../../client/operations';\n",
    [tool + 'format/operations.ts']: "import type { Point } from '../client/place';\n",
    [tool + 'service/calls/one.ts']: "import { add } from '../../../y/client/public';\n",
  });
  assert.equal(refused.length, 3);
  assert.match(nth(refused, 0), /^src\/tools\/adp-users\/x\/service\/agent\/agent\.ts: imports .*format\/ folder$/);
});

test('a declaration of a tool that the storage reads imports nothing of a page', () => {
  const texts = {
    'src/core/service/catalogue/kinds.ts': "import { kind } from '../../../tools/adp-users/data-entity/client/kind';\n",
    'src/tools/adp-users/data-entity/client/kind.ts':
      "import type { Item } from '../../../../core/client/portal/ide/types';\nimport { x } from './tools-names';\n",
    'src/tools/adp-users/data-entity/client/tools-names.ts': 'export const x = 1;\n',
    'src/tools/adp-users/data-entity/client/view.ts':
      "import { state } from '../../../../core/client/portal/tool/kit';\n",
  };
  assert.deepEqual(declarationsIn(texts), [], 'a type is gone once it is built, and a view the storage never reaches');
  texts['src/tools/adp-users/data-entity/client/tools-names.ts'] = "import { h } from 'preact';\nexport const x = 1;\n";
  assert.deepEqual(declarationsIn(texts), [
    'src/tools/adp-users/data-entity/client/tools-names.ts: the storage reads it (through src/core/service/catalogue/kinds.ts), and it imports preact, which is of a page; a declaration of a tool imports nothing of a page',
  ]);
  texts['src/tools/adp-users/data-entity/client/tools-names.ts'] =
    "import { KINDS } from '../../../../core/client/portal/tool/kit';\n";
  assert.equal(declarationsIn(texts).length, 1);
});

test("the code that is no one tool's names no tool that can be taken away", () => {
  const named = [
    { name: 'platform-data-store', folder: 'platform-data-store', type: 'adp/platform-data-store' },
    { name: 'web-page', folder: 'web-page', type: 'adp/web-page' },
  ];
  const names = (file: string, text: string, allowed = {}): string[] =>
    kindNamesIn({ [file]: text }, named, allowed).map(one => one.replace(/, of the tool.*$/, ''));
  assert.deepEqual(names('src/core/service/workspace/project.ts', "const a = 'platform-data-store';\n"), [
    'src/core/service/workspace/project.ts:1: names platform-data-store',
  ]);
  assert.deepEqual(names('src/core/service/workspace/project.ts', "const a = 'adp/platform-data-store';\n"), [
    'src/core/service/workspace/project.ts:1: names adp/platform-data-store',
  ]);
  assert.deepEqual(names('src/core/client/x.ts', "import { a } from '../../tools/adp-users/web-page/client/view';\n"), [
    'src/core/client/x.ts:1: names web-page',
  ]);
  /* an ordinary word is no kind: what a kind is called has its hyphens */
  assert.deepEqual(names('src/core/client/x.ts', "const a = 'page';\n"), []);
  assert.deepEqual(names('src/core/client/x.ts', "if (item.kind === 'web-page') go();\n"), [
    'src/core/client/x.ts:1: names web-page',
  ]);
  assert.deepEqual(names('src/core/client/x.ts', "const a = { accepts: ['structure-group', 'web-page'] };\n"), [
    'src/core/client/x.ts:1: names web-page',
  ]);
  /* the folder of a tool is its own, and a comment says what it likes */
  assert.deepEqual(names('src/tools/adp-users/web-page/client/view.ts', "const a = 'platform-data-store';\n"), []);
  assert.deepEqual(names('src/core/client/x.ts', "/* 'platform-data-store' */\n"), []);
  /* what checks.names.json allows passes, and an exception no longer needed is reported */
  const allowed = { 'src/core/client/x.ts': { names: ['platform-data-store'], reason: 'r' } };
  assert.deepEqual(names('src/core/client/x.ts', "const a = 'platform-data-store';\n", allowed), []);
  assert.deepEqual(names('src/core/client/x.ts', 'const a = 1;\n', allowed), [
    'checks.names.json: src/core/client/x.ts no longer names platform-data-store; take it off the list',
  ]);
});

test('the pages as they are pass', async () => {
  assert.deepEqual(await checkBoundary(), []);
});

test('every backend has a folder of its own, beside what they share and the example data', async () => {
  const dir = 'src/core/service/backends/';
  /* a backend the worker serves (etalii.adp spec 109) has no code of its own: what it starts the worker on and where
     its files are kept is said where a backend is picked */
  const SERVED = new Set(['memory', 'browser', 'empty', 'administration', 'clone']);
  const FOLDERS = [...new Set([...BACKENDS, ...MADE_BY_PAGES].map(name => (SERVED.has(name) ? 'worker' : name)))];
  const entries = await readdir(dir, { withFileTypes: true });
  assert.deepEqual(
    entries
      .filter(e => e.isDirectory())
      .map(e => e.name)
      .sort(),
    [...FOLDERS, 'wire'].sort(),
  );
  assert.deepEqual(
    entries
      .filter(e => !e.isDirectory())
      .map(e => e.name)
      .sort(),
    ['index.ts', 'names.ts'],
    'beside the folders there are only the module that picks a backend and the names it picks by',
  );
  for (const name of FOLDERS) {
    assert.ok(existsSync(dir + name + '/index.ts'), name + ' has no index.ts');
  }
});

test("the relay to GitHub imports nothing of Plicea's, and the worker of a clone nothing of the IDE's window", () => {
  assert.equal(find('src/collaboration-relay/worker.ts', "import { relay } from './handler';").length, 0);
  assert.equal(
    find('src/collaboration-relay/handler.ts', "const a = await fetch('https://github.com');").length,
    0,
    'the relay reaches GitHub',
  );
  assert.ok(
    find('src/collaboration-relay/handler.ts', "import { x } from '../core/storage/rules';").some(found =>
      found.includes('the relay imports'),
    ),
  );
  assert.ok(
    find('src/collaboration-relay/handler.ts', "import { x } from '../core/git/program/run';").some(found =>
      found.includes('the relay imports'),
    ),
  );
  assert.ok(
    find('src/core/client/worker/main.ts', "import { x } from '../portal/ide/window/shell';").some(found =>
      found.includes('the worker of a clone'),
    ),
  );
  assert.ok(
    find('src/core/client/worker/main.ts', "import { x } from '../../../tools/adp-users/scribbles/client/draw';").some(
      found => found.includes('the worker of a clone'),
    ),
  );
  /* it keeps the clone in the browser's database, and holds the worker's end of the wire's connection over a port */
  assert.equal(
    find(
      'src/core/client/worker/online.ts',
      "import { portSocket } from '../../service/backends/worker/port-socket';\nvoid navigator.locks.request('x', () => 1);",
    ).length,
    0,
  );
  assert.ok(
    find('src/core/client/worker/online.ts', "import { x } from '../../service/backends/hosted';").some(found =>
      found.includes('pages read through storage/index'),
    ),
  );
  assert.ok(find('src/core/client/portal/ide/x.ts', "void navigator.locks.request('x', () => 1);").length > 0);
});

test('a page reaches what is behind the storage only through the sets it is given, and a tool its declarations', () => {
  const page = 'src/core/client/portal/ide/tree/explorer.ts';
  /* a backend, and a file of a tool's form on disk */
  assert.ok(find(page, "import { x } from '../../../../service/backends/slow';").length >= 1);
  assert.ok(find(page, "import { kind } from '../../../../../tools/adp-users/web-page/kind';").length >= 1);
  /* a form on disk: a page asks a form by the kind, of the sets it is given, and hands no tool's form on to the tools */
  assert.ok(
    find('src/core/client/portal/tool/kit.ts', "import { form } from '../../../../tools/adp-users/web-page/disk/disk';")
      .length >= 1,
  );
  /* a tool of the pages and the kind it declares beside them */
  assert.equal(find('src/tools/adp-users/web-page/client/view.ts', "import { kind } from '../kind';").length, 0);
  /* what is behind the storage may keep and reach what a page may not */
  assert.equal(
    find('src/core/service/backends/hosted/web-socket.ts', "const tabs = new BroadcastChannel('a');").length,
    0,
  );
  assert.ok(find(page, 'const socket = new WebSocket(address);').length >= 1);
});

test('git is run and what it wrote is read in two files alone', () => {
  const runs = "import { changing, runGit } from '../../../git/program/run';\nawait runGit(folder, 'refs');";
  const asked = find('src/core/service/workspace/files/links.ts', runs);
  assert.equal(asked.length, 1);
  assert.match(
    nth(asked, 0),
    /^src\/core\/service\/workspace\/files\/links\.ts:1: runGit is imported outside src\/core\/git\/program\/run\.ts/,
  );
  /* in the folders of git as well: the modules of the program's git ask the port */
  assert.equal(find('src/core/git/program/repository.ts', "import { runGit } from './run';").length, 1);
  assert.equal(
    find(
      'src/tools/base/git-storage/service/steps/steps.ts',
      "import { type Ran } from '../../../../../core/git/program/run';",
    ).length,
    1,
  );
  assert.equal(find('src/core/git/program/log.ts', "import { parseCommits } from './answers';").length, 1);
  /* the two files that read git, and whoever waits for a change of a repository or reads a refusal */
  assert.equal(find('src/core/git/program/answers.ts', "import { runGit, type Ran } from './run';").length, 0);
  assert.equal(find('src/core/git/program/log.ts', "import { git } from './answers';").length, 0);
  assert.equal(
    find(
      'src/core/service/workspace/files/links.ts',
      "import { changing, GitRefused } from '../../../git/program/run';",
    ).length,
    0,
  );
});

test("isomorphic-git answers in the browser's git and the worker of the clone alone", () => {
  const uses = "import git from 'isomorphic-git';";
  assert.equal(find('src/core/service/backends/browser/index.ts', uses).length, 1);
  assert.equal(find('src/core/git/program/log.ts', "import http from 'isomorphic-git/http/web';").length, 1);
  assert.equal(find('src/core/git/browser/reads.ts', uses).length, 0);
  assert.equal(find('src/core/client/worker/published.ts', uses).length, 0);
});

test("the browser's git knows the program's git by its types and its refusal alone", () => {
  const found = find(
    'src/core/git/browser/reads.ts',
    "import { GitRefused, tracked, type GitRow } from '../program/run';",
  );
  assert.equal(found.length, 1);
  assert.match(nth(found, 0), /the browser's git imports tracked of the program's git/);
  assert.equal(
    find('src/core/git/browser/reads.ts', "import { GitRefused, type GitRow } from '../program/run';").length,
    0,
  );
  assert.equal(
    find('src/core/git/browser/index.ts', "import type { GitRow, RowValues } from '../program/run';").length,
    0,
  );
});

/* etalii.adp spec 109, contracts/window-state.md: what the checks refuse of the window's state and its parts */
test('nothing names a part to have it drawn: no repaint, and parts.ts is imported where a part is registered alone', () => {
  for (const planted of [
    "import { repaint } from './repaint';",
    "repaint('explorer');",
    'repaintAll();',
    "import { nudge } from './window/parts';",
  ]) {
    assert.equal(find('src/core/client/portal/ide/open.ts', planted).length, 1, planted);
  }
  assert.equal(find('src/tools/adp-users/web-page/client/view.ts', "repaint('editor');").length, 1, 'in a tool');
  /* the shell registers the parts, and a lookup says to parts.ts that it waits */
  assert.equal(find('src/core/client/portal/ide/window/shell.ts', "import { part } from './parts';").length, 0);
  assert.equal(find('src/core/client/portal/ide/model.ts', "import { awaited } from './window/parts';").length, 0);
  /* the parts a tool is drawn with are another module of that name */
  assert.equal(
    find('src/core/client/portal/ide/tools/tool-parts.ts', "import { type Tool } from '../../tool/parts';").length,
    0,
  );
  /* a page asks the storage to draw a document again by another word */
  assert.equal(find('src/tools/base/collaborate/client/hosted.ts', 'this.page.redraw();').length, 0);
});

test('the window state is kept by the one effect of state.ts: keep is imported nowhere else', () => {
  assert.equal(find('src/core/client/portal/ide/window/docks.ts', "import { keep, state } from '../state';").length, 1);
  assert.equal(find('src/core/client/portal/ide/tools/code.ts', "import { keep } from '../state';").length, 1);
  assert.equal(find('src/core/client/portal/ide/state.ts', 'keep();').length, 0);
  /* a function of a tool that is called keep is its own */
  assert.equal(find('src/tools/libraries/library-geo/geo.ts', 'const keep = () => 1;\nkeep();').length, 0);
});

test('a part changes no state while it draws', () => {
  const registered = (body: string) => `part('title', () => {\n  readsStore('Git');\n${body}\n});`;
  for (const planted of [
    "  state.search = '';",
    "  update('expanded', set => void set.clear());",
    '  changes(() => undefined);',
  ]) {
    assert.match(
      find('src/core/client/portal/ide/window/shell.ts', registered(planted))[0] ?? '',
      /a part changes the window's state/,
      planted,
    );
  }
  assert.match(
    find(
      'src/core/client/portal/ide/window/shell.ts',
      "shown('git', ['Git'], () => {\n  state.document = ROOT;\n});",
    )[0] ?? '',
    /^src\/core\/client\/portal\/ide\/window\/shell\.ts:2: a part changes the window's state/,
  );
  /* reading the state, and comparing it, is what a part does */
  assert.equal(
    find('src/core/client/portal/ide/window/shell.ts', registered('  if (state.search === "") renderTitle();')).length,
    0,
  );
  assert.equal(find('src/core/client/portal/ide/window/shell.ts', registered('  renderTitle();')).length, 0);
});

test("a tool's tests use the shared tests' helpers through test/support/ alone", () => {
  const file = 'src/tools/adp-users/knowledge-designer/tests/real-table.test.ts';
  const refused =
    /a test of a tool imports .*; a tool's tests use the shared tests' helpers through test\/support\/ alone/;
  assert.ok(
    find(file, "const a = 1;\nimport { adp } from '../../../../../test/unit/on-disk';").some(
      f => f.startsWith(`${file}:2:`) && refused.test(f),
    ),
  );
  assert.ok(!find(file, "import { adp } from '../../../../../test/support/for-tools';").some(f => refused.test(f)));
  assert.ok(!find('test/unit/disk.test.ts', "import { adp } from './on-disk';").some(f => refused.test(f)));
});

test('a tool uses another through its public face, and what several share is a tool of its own', () => {
  const view = 'src/tools/adp-users/data-graph-view/client/view.ts';
  const kept = 'a file another tool keeps to itself';
  /* the guard of the task: a view of a knowledge graph imports what the knowledge graph keeps to itself */
  assert.ok(
    find(view, "const a = 1;\nimport * as graph from '../../data-knowledge-graph/client/shared';").some(
      f => f.startsWith(`${view}:2:`) && f.includes(kept),
    ),
  );
  assert.ok(find(view, "import { ask } from '../../data-knowledge-graph/client/query';").some(f => f.includes(kept)));
  /* its public faces and its own files are open to it, and so are those of the tools of shared code */
  for (const named of [
    '../../data-knowledge-graph/client/public',
    '../../data-gis-geojson/public',
    '../../data-gis-geojson/service/public.ts',
    './view.tsx',
    '../document',
    '../../library-graph-query/public',
    '../../library-graph-query/client/public',
  ]) {
    assert.deepEqual(
      find(view, `import { a } from '${named}';`).filter(f => f.includes('another tool')),
      [],
      named,
    );
  }
  /* what such a tool keeps to itself is not */
  assert.ok(find(view, "import { a } from '../../library-geo/geo';").some(f => f.includes(kept)));
  /* and shared code outside every tool is refused */
  assert.equal(sharedFoldersIn({ 'src/tools/adp-users/_lib/geo/geo.ts': '' }).length, 1);
  /* nor any folder of a set: what gathered a set's tools for each side is made while a bundle is made now */
  assert.equal(
    sharedFoldersIn({ 'src/tools/adp-users/_client/a.ts': '', 'src/tools/adp-users/_service/b.ts': '' }).length,
    2,
  );
  /* the contracts every tool goes by are no set's */
  assert.deepEqual(
    sharedFoldersIn({ 'src/core/loader/client/page-tools.ts': '', 'src/core/platform/service/items.ts': '' }),
    [],
  );
});

test("no code of one tool is in src/tools outside that tool's folder", () => {
  const tool = 'src/tools/libraries/library-geo/tool.ts';
  /* code no tool owns that imports a tool, as the filter bar did from src/tools/_client/, is refused */
  assert.equal(
    outsideToolsIn({
      [tool]: '',
      'src/tools/_client/filter-bar.tsx': "import { ico } from '../ide/ide-symbols/client/public';",
    }).length,
    1,
  );
  assert.equal(
    outsideToolsIn({ [tool]: '', 'src/tools/adp-users/_client/a.ts': "import { b } from '../library-geo/public';" })
      .length,
    1,
  );
  /* a folder of a set without a tool.ts, as the generic designers were, is refused */
  assert.equal(outsideToolsIn({ 'src/tools/base/designers/form/index.ts': '' }).length, 1);
  /* and a file of a set's own */
  assert.equal(outsideToolsIn({ 'src/tools/base/helpers.ts': '' }).length, 1);
  /* a tool's own files and the contract, which imports none, pass */
  assert.deepEqual(
    outsideToolsIn({
      [tool]: '',
      'src/tools/libraries/library-geo/geo.ts': "import { a } from '../../../core/platform/kind';",
      'src/core/platform/service/items.ts': "import type { c } from '../kind';",
    }),
    [],
  );
});

test('a generic designer is what every tool and the page may build from, and it imports no tool', () => {
  const designer = /a designer imports .*, of a tool/;
  assert.ok(
    find(
      'src/tools/base/library-designers/form/index.ts',
      "import { a } from '../../../adp-users/web-page/public';",
    ).some(f => designer.test(f)),
  );
  assert.deepEqual(
    find(
      'src/tools/base/library-designers/form/index.ts',
      "import { perView } from '../../../../core/client/portal/tool/kit';",
    ),
    [],
  );
  /* a tool imports it as it is, and the page's text editor too */
  assert.deepEqual(
    find('src/tools/adp-users/ai-agent/client/view.ts', "import { form } from '../../../base/library-designers/form';"),
    [],
  );
  assert.deepEqual(
    find(
      'src/core/client/portal/ide/tools/code.ts',
      "import { highlight } from '../../../../../tools/base/library-designers/code/highlight';",
    ),
    [],
  );
});

test('the form of a project on disk is read by the storage, the program and the tools, and knows none of them', () => {
  const page = 'the form of a project on disk; the page reaches it through the storage';
  assert.ok(
    find('src/core/client/ide/main.ts', "import { readLevel } from '../../disk/level';").some(f => f.includes(page)),
  );
  assert.ok(
    find(
      'src/tools/adp-users/web-page/client/view.ts',
      "import { readLevel } from '../../../../core/disk/level';",
    ).some(f => f.includes(page)),
  );
  for (const [file, named] of [
    ['src/core/storage/stores/content.ts', '../../disk/names'],
    ['src/core/service/workspace/project.ts', '../../disk/level'],
    ['src/tools/adp-users/knowledge-designer/disk/disk.ts', '../../../../core/disk/names'],
    ['src/core/client/worker/main.ts', '../../disk/level'],
  ] as const) {
    assert.ok(!find(file, `import { a } from '${named}';`).some(f => f.includes(page)), file);
  }
  assert.ok(
    find('src/core/disk/level.ts', "import { a } from '../service/making/project';").some(f =>
      f.includes('imports ../service/making/project'),
    ),
  );
});

test('the page hands its host to a tool where it calls one, and no module holds one for others to import', () => {
  const holds = 'holds a host for others to import';
  assert.ok(
    find('src/tools/adp-users/web-page/client/view.ts', 'export const host = { items: {} };\n').some(f =>
      f.includes(holds),
    ),
  );
  assert.ok(find('src/core/client/portal/tool/kit.ts', 'export let host = null;\n').some(f => f.includes(holds)));
  /* the page keeps its own, and the page's files import it */
  assert.deepEqual(
    find('src/core/client/portal/ide/tool-host.ts', 'export const toolHost = {};\n').filter(f => f.includes(holds)),
    [],
  );
  assert.deepEqual(find('src/core/client/portal/ide/properties.ts', "import { toolHost } from './tool-host';"), []);
  /* a tool, and anything outside the page, does not */
  assert.ok(
    find(
      'src/tools/adp-users/web-page/client/view.ts',
      "import { toolHost } from '../../../../core/client/portal/ide/tool-host';",
    ).length > 0,
  );
  assert.ok(
    find('test/unit/a.test.ts', "import { toolHost } from '../../src/core/client/portal/ide/tool-host';").some(f =>
      f.includes("the page's host"),
    ),
  );
});

test('an import that goes up a layer is refused, unless checks.layers.json lists it, and the list only shrinks', () => {
  const up = "import type { Tool } from '../client/contract/contract';\n";
  const down = "import { log } from '../log';\n";
  const pair = 'src/core/storage/text.ts -> src/core/client/contract/contract';
  const contract = { 'src/core/client/contract/contract.ts': '' };
  const refused = layersIn({ 'src/core/storage/text.ts': up, ...contract }, {});
  assert.equal(refused.length, 1);
  assert.match(
    nth(refused, 0),
    /shared imports src\/core\/client\/contract\/contract, of tool-contract, a layer above it/,
  );
  assert.deepEqual(layersIn({ 'src/core/storage/text.ts': up, ...contract }, { one: { imports: [pair] } }), []);
  assert.deepEqual(layersIn({ 'src/core/storage/text.ts': down }, {}), []);
  assert.deepEqual(layersIn({ 'src/core/storage/text.ts': down }, { one: { imports: [pair] } }), [
    `checks.layers.json: ${pair} no longer goes up; take it off the list`,
  ]);
  /* a tool sits above its foundations, and below the storage */
  assert.equal(
    layersIn({ 'src/tools/adp-users/x/client/a.ts': "import { Storage } from '../../../../core/storage/index';\n" }, {})
      .length,
    1,
  );
});

/* git, and the Git store the git-storage tool serves, reach the program only through what they are handed: the port and
   the StoreHost (etalii.adp spec 113, FR-004, FR-013). Read from the files as they are, so a new import of the
   program fails here even where checks.layers.json were to list it. A tool's own tests make a program to try it on. */
test('nothing of git or of the git-storage tool imports the program', async () => {
  const { readFile } = await import('node:fs/promises');
  const { dirname, join, normalize } = await import('node:path');
  const reached: string[] = [];
  for (const folder of ['src/core/git', 'src/tools/base/git-storage']) {
    const files = (await readdir(folder, { recursive: true })).filter(
      file => /\.tsx?$/.test(file) && !/(^|\/)tests\//.test(file),
    );
    assert.ok(files.length, `${folder} has files`);
    for (const file of files) {
      const path = join(folder, file);
      const text = await readFile(path, 'utf8');
      for (const found of text.matchAll(/(?:from|import)\s*\(?\s*'(\.[^']+)'/g)) {
        const [, named] = leading(found, 2);
        if (normalize(join(dirname(path), named)).startsWith('src/core/service/')) {
          reached.push(`${path} -> ${named}`);
        }
      }
    }
  }
  assert.deepEqual(reached, []);
});

/* etalii.adp spec 113, PP-1 and PP-2: the page reaches the tools of the base through the sets it is given and the
   tools it loads alone, and those tools reach the shell only through what it hands them. The symbols of the IDE (ide-symbols) are the
   one exception the page imports: its menus, title bar and Explorer draw icons before any tool is gathered
   (scripts/checks.mjs, SYMBOLS) */
test('the page imports no tool of the base, and those tools import nothing of the shell', async () => {
  const { readFile } = await import('node:fs/promises');
  const { dirname, join, normalize } = await import('node:path');
  const reached: string[] = [];
  const imports = async (folder: string, wrong: (to: string) => boolean): Promise<void> => {
    const files = (await readdir(folder, { recursive: true })).filter(
      file => /\.tsx?$/.test(file) && !/(^|\/)tests\//.test(file),
    );
    assert.ok(files.length, `${folder} has files`);
    for (const file of files) {
      const path = join(folder, file);
      const text = await readFile(path, 'utf8');
      for (const found of text.matchAll(/(?:from|import)\s*\(?\s*'(\.[^']+)'/g)) {
        const [, named] = leading(found, 2);
        if (wrong(normalize(join(dirname(path), named)))) {
          reached.push(`${path} -> ${named}`);
        }
      }
    }
  };
  await imports(
    'src/core/client',
    to =>
      (to.startsWith('src/tools/base/') || to.startsWith('src/tools/ide/')) &&
      !to.startsWith('src/tools/base/library-designers/') &&
      !to.startsWith('src/tools/ide/ide-symbols/'),
  );
  await imports('src/tools/base', to => to.startsWith('src/core/client/portal/ide/'));
  await imports('src/tools/ide', to => to.startsWith('src/core/client/portal/ide/'));
  assert.deepEqual(reached, []);
});

test('files that import each other, through a type as well, are refused, and the composition roots are left out', () => {
  const texts = {
    'src/core/a.ts': "import type { B } from './b';\nexport type A = B;\n",
    'src/core/b.ts': "import { c } from './c';\nexport type B = string;\n",
    'src/core/c.ts': "import type { A } from './a';\nexport const c = 1;\n",
  };
  const refused = cyclesIn(texts);
  assert.equal(refused.length, 1);
  assert.match(
    nth(refused, 0),
    /^src\/core\/a\.ts: 3 files import each other \(src\/core\/a\.ts, src\/core\/b\.ts, src\/core\/c\.ts\)/,
  );
  assert.deepEqual(cyclesIn({ ...texts, 'src/core/c.ts': 'export const c = 1;\n' }), []);
  /* a module that gives an entry point its tools composes what imports it back */
  assert.deepEqual(
    cyclesIn({
      'src/core/service/workspace/tools/tools-given.ts': "import { kind } from '../one';\n",
      'src/core/service/workspace/one.ts': "import type { K } from './tools/tools-given';\nexport const kind = 1;\n",
    }),
    [],
  );
});

test('two folders that import each other are refused, in the direction with the fewer imports (ADP-DEPEND-002)', () => {
  const texts = {
    'src/core/disk/a.ts': "import type { B } from '../loader/b';\nexport const a = 1;\n",
    'src/core/loader/b.ts': "import { a } from '../disk/a';\nexport const b = a;\n",
    'src/core/loader/c.ts': "import { a } from '../disk/a';\nexport const c = a;\n",
    /* the files of one folder, and an import one way, are no such pair */
    'src/core/loader/d.ts': "import { b } from './b';\nimport { log } from '../log';\nexport const d = [b, log];\n",
    'src/core/log.ts': 'export const log = 1;\n',
  };
  const refused = twoWayIn(texts);
  assert.equal(refused.length, 1);
  assert.match(nth(refused, 0), /^src\/core\/disk\/a\.ts:1: src\/core\/disk imports src\/core\/loader\/b\.ts, and /);
  assert.deepEqual(twoWayIn({ ...texts, 'src/core/disk/a.ts': 'export const a = 1;\n' }), []);
  /* two tools are two folders, and so are two folders of the pages */
  for (const [one, other, back] of [
    ['src/tools/base/one/public.ts', 'src/tools/base/other/public.ts', '../one/public'],
    ['src/core/client/ide/one.ts', 'src/core/client/portal/other.ts', '../ide/one'],
  ] as const) {
    const to = one.includes('/tools/') ? '../other/public' : '../portal/other';
    assert.equal(twoWayIn({ [one]: `export * from '${to}';\n`, [other]: `import '${back}';\n` }).length, 1, one);
  }
});

test('the kit hands the tools the page primitives through page-base alone (etalii.adp spec 116, part G)', () => {
  const kit = 'src/core/client/portal/tool/kit.ts';
  for (const module of ['dom', 'drag', 'keys', 'dialogs/popups']) {
    assert.ok(
      find(kit, `export { a } from '../${module}';`).some(one => one.includes('through page-base alone')),
      module,
    );
  }
  assert.deepEqual(
    find(kit, `export { a } from '../page-base';`).filter(one => one.includes('page-base alone')),
    [],
  );
});

test("a shared test imports nothing a tool keeps to itself: a tool's tests are in its folder", () => {
  const importing = (named: string): string[] => testsIn({ 'test/unit/part.test.ts': `import { a } from '${named}';` });
  const tool = '../../src/tools/ide/ide-io/0.0.1/';
  for (const own of ['service/processes-of', 'client/part', 'tests/support', 'disk/disk']) {
    assert.match(nth(importing(tool + own), 0), /^test\/unit\/part\.test\.ts:1: .*a tool keeps to itself/, own);
  }
  for (const open of ['service/public', 'client/public', 'public', 'tool']) {
    assert.deepEqual(importing(tool + open), [], open);
  }
});

test('the view of a tool is loaded once an item of it is opened, never with the page', () => {
  const client = 'src/tools/adp-users/part/0.0.1/client/';
  const statement = { [`${client}client.ts`]: "import { view } from './view';\nimport { label } from './properties';" };
  const lazy = "export const view = later(() => import('./opened.tsx'));";
  const refused = (texts: Record<string, string>): string[] => lazyIn({ ...statement, ...texts });
  assert.deepEqual(refused({ [`${client}view.ts`]: lazy, [`${client}opened.tsx`]: '' }), []);
  assert.deepEqual(
    refused({ [`${client}view.ts`]: lazy, [`${client}properties.ts`]: "import type { Part } from './opened';" }),
    [],
    'a type is gone once it is built',
  );
  assert.match(nth(refused({ [`${client}view.ts`]: "export { view } from './opened.tsx';" }), 0), /view\.ts:1: loads/);
  const through = { [`${client}view.ts`]: lazy, [`${client}properties.ts`]: "\nimport { label } from './opened';" };
  assert.match(nth(refused(through), 0), /properties\.ts:2: loads \.\/opened with the page/);
  assert.match(nth(refused({ [`${client}view.tsx`]: '' }), 0), /the template of a view is opened\.tsx/);
});

test('a folder says what its files are for, a tool names its folders as every tool, and a full folder is grouped', () => {
  const tool = 'src/tools/adp-users/part/0.0.1/';
  assert.deepEqual(foldersIn([`${tool}client/view.ts`, `${tool}format/read.ts`, 'src/core/platform/order.ts']), []);
  assert.match(
    nth(foldersIn(['src/core/client/common/dom.ts']), 0),
    /^src\/core\/client\/common\/: .*ADP-STRUCTURE-008/,
  );
  assert.match(nth(foldersIn([`${tool}client/utils/dom.ts`]), 0), /utils is the name of any file/);
  assert.match(nth(foldersIn([`${tool}model/read.ts`]), 0), /model\/: a tool has this in its format\/ folder/);
  assert.deepEqual(
    foldersIn([`${tool}service/agent/agent.ts`, `${tool}service/agent/meta.ts`, `${tool}service/calls/calls.ts`]),
    [],
  );
  assert.match(
    nth(foldersIn([`${tool}agent.ts`]), 0),
    /agent\.ts: agent\.ts of a tool is in its service\/agent\/ folder/,
  );
  assert.match(nth(foldersIn([`${tool}service/calls.ts`]), 0), /calls\.ts of a tool is in its service\/calls\/ folder/);
  /* the id of a tool says a technology with one word, and ide- is the system tools' */
  assert.deepEqual(
    foldersIn(['src/tools/external/code-dotnet-solution/0.0.1/tool.ts', 'src/tools/ide/ide-shell/0.0.1/tool.ts']),
    [],
  );
  assert.match(
    nth(foldersIn(['src/tools/external/code-net-solution/0.0.1/tool.ts']), 0),
    /says dotnet, as every id does, not net/,
  );
  assert.match(
    nth(foldersIn(['src/tools/adp-users/source-tscript/0.0.1/tool.ts']), 0),
    /says typescript, as every id does/,
  );
  assert.match(
    nth(foldersIn(['src/tools/adp-users/ide-tool-builder/0.0.1/tool.ts']), 0),
    /ide- begins the id of a system tool/,
  );
  assert.deepEqual(foldersIn(['src/core/platform/service/agent.ts']), [], 'only the files of a tool');
  assert.deepEqual(
    foldersIn([`${tool}disk/templates/web/lib/utils/dom.ts`]),
    [],
    "a template is of the person's project",
  );
  const many = Array.from({ length: MOST_FILES + 1 }, (_, at) => `src/core/part/file-${at}.ts`);
  assert.deepEqual(foldersIn(many.slice(1)), []);
  assert.match(nth(foldersIn(many), 0), /^src\/core\/part\/: it holds 16 files of code/);
});

test('what looks like a key to a service is found, and data and names that do not are left', () => {
  /* joined here, so that this file holds none itself */
  for (const key of [`AKIA${'A1'.repeat(8)}`, `ghp_${'a1'.repeat(18)}`, `sk-ant-${'a1'.repeat(10)}`]) {
    assert.deepEqual(keysIn(`const a = '${key}';`), [key]);
  }
  assert.deepEqual(keysIn(`-----BEGIN ${'PRIVATE KEY'}-----`).length, 1);
  assert.deepEqual(keysIn("'AAEAEAARAB' + 'IAEAASABMAFAAVABYAFAAWABcA'; AKIA; ghp_token"), []);
});

test('a path that a document or a comment names is there, and what is made or is another repository has is left', () => {
  const there = placesOf(['src/core/platform/order.ts', 'docs/tools.md']);
  const gone = (file: string, text: string): string[] => goneIn(file, text, there);
  assert.match(
    nth(gone('docs/a.md', 'One.\n\nRead `src/core/platform/kinds.ts`.'), 0),
    /^docs\/a\.md:3: names src\/core\/pl/,
  );
  assert.equal(gone('src/a.ts', '/* as docs/old.md says */').length, 1);
  for (const text of [
    '/* src/core/platform/order.ts, src/core/platform/order, src/core/ and docs/tools.md */',
    "const at = 'src/core/gone.ts';",
    "/* src/tools/<set>/<tool>/tool.ts, src/tools/*, etalii.adp's docs/terminology.md, src/core/storage/gen/a.ts */",
    '/* https://github.com/etalii-adp/etalii.adp/blob/develop/docs/terminology.md, src/main.rs */',
  ]) {
    assert.deepEqual(gone('src/a.ts', text), [], text);
  }
});

test('a name is spelled the way of the United States, and a name of another or one that files hold is left', () => {
  /* joined here, so that this file holds no British form itself */
  const british = (start: string, end: string): string => start + end;
  const british1 = british('col', 'our');
  assert.equal(spelledHere(`text${british('Col', 'our')}Of`), 'textColorOf');
  assert.equal(spelledHere(british('NOTE_COL', 'OURS')), 'NOTE_COLORS');
  assert.equal(spelledHere(british('cent', 're')), 'center');
  assert.equal(spelledHere(british('label', 'led')), 'labeled');
  assert.equal(spelledHere(british('organ', 'isation')), 'organization');
  assert.equal(spelledHere('cancelLabel'), 'cancelLabel', 'two words that meet are no British form');
  assert.equal(spelledHere('catalogue'), 'catalogue');
  const tool = 'src/tools/adp-users/part/0.0.1/';
  assert.deepEqual(spellingIn({ [`${tool}client/view.ts`]: 'const color = center(labeled);' }, {}), []);
  assert.match(
    nth(spellingIn({ [`${tool}client/view.ts`]: `const text${british('Col', 'our')} = 1;` }, {}), 0),
    /view\.ts: text\w+ is spelled textColor here.*docs\/naming\.md/,
  );
  assert.match(
    nth(spellingIn({ [`${tool}client/view.css`]: `/* the ${british1} */` }, {}), 0),
    /is spelled color here/,
  );
  assert.deepEqual(
    spellingIn(
      { [`${tool}client/view.ts`]: `read(\`a\\n${british1}: red\`, ${british('IfcCol', 'ourRgb')})` },
      { written: { names: [british1] } },
    ),
    [],
    'a name that is listed, and a name of the IFC schema',
  );
  assert.deepEqual(
    spellingIn({ [`${tool}disk/templates/web/page.ts`]: `const ${british1} = 1;` }, {}),
    [],
    "a template is of the person's project",
  );
});

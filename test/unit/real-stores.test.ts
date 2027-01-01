/* The stores of a real workspace beside the hierarchy and the files (FR-024 to FR-026, FR-049, SC-009; research R16,
   R19): the errors of a project's files with the files each disables, the settings of the levels as the files hold
   them, the window's state per account and project on this computer, and what is not connected, refused in words. */
// tag: real git
import { nth, present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { fromBinary } from '@bufbuild/protobuf';
import { Agent } from '../../src/core/storage/gen/adp/storage/v1/agent_pb';
import { Catalogue } from '../../src/core/storage/gen/adp/storage/v1/catalogue_pb';
import { Content } from '../../src/core/storage/gen/adp/storage/v1/content_pb';
import { Git } from '../../src/core/storage/gen/adp/storage/v1/git_pb';
import { History } from '../../src/core/storage/gen/adp/storage/v1/history_pb';
import { Layer, Layers } from '../../src/core/storage/gen/adp/storage/v1/layers_pb';
import { Levels, ViewMode } from '../../src/core/storage/gen/adp/storage/v1/levels_pb';
import { Projects } from '../../src/core/storage/gen/adp/storage/v1/projects_pb';
import { Solution } from '../../src/core/storage/gen/adp/storage/v1/solution_pb';
import {
  Severity,
  Status,
  StatusSnapshotSchema,
  type Problem,
} from '../../src/core/storage/gen/adp/storage/v1/status_pb';
import { Workbench } from '../../src/core/storage/gen/adp/storage/v1/workbench_pb';
import { FAULTS, FINE, make, repair, type Fault } from '../errors/make.mjs';
import { fileOf, makeLarge } from '../git/large.mjs';
import { adp, commit, moments, tempFolder, write } from './on-disk';
import { account, program, SILENT, type Page } from './program';
import { parse } from 'yaml';
import { Refused } from '../../src/core/storage/backend';
import { hierarchy, refused, soon } from './support';

/* a page on the program with a folder open as a project; the test says itself what changed in the folder */
async function opened(folder: string) {
  const { workspace, home } = await program({ watching: { watcher: SILENT } });
  const page = await account(workspace, 'Dana Lee', 'dana@example.test');
  const added = await page.wire.call(Projects.method.add, { folder });
  const projectId = present(added.project, 'added.project').id;
  await page.wire.call(Projects.method.open, { projectId });
  /* what is wrong is read while the page goes to the IDE, and the list knows it from then on */
  await page.wire.call(Status.method.read, { projectId });
  const open = await page.wire.call(Projects.method.open, { projectId });
  return {
    workspace,
    home,
    page,
    projectId,
    errors: present(open.project, 'open.project').errors,
    close: () => {
      page.wire.close();
      workspace.opened.close();
    },
  };
}
const statusTold = (page: Page, from: number): Problem[][] =>
  page.events
    .slice(from)
    .filter(event => event.store === 'Status')
    .map(event => fromBinary(StatusSnapshotSchema, event.changes).problems);

test('every error of a project’s files is a problem with the files it touches, disables exactly those, and is gone when it is repaired', async () => {
  const folder = join(await tempFolder('faults'), 'faults');
  await make(folder);
  commit(folder);
  const { workspace, page, projectId, errors, close } = await opened(folder);
  assert.equal(errors, FAULTS.length, 'The list does not say how many errors the project has.');
  const all = (await hierarchy(page.wire, projectId)).items;
  const read = async (): Promise<Problem[]> => (await page.wire.call(Status.method.read, { projectId })).problems;
  const of = (problems: Problem[], fault: Fault): Problem[] =>
    problems.filter(problem => problem.code === fault.code && problem.message.includes(fault.says));

  const problems = await read();
  assert.equal(problems.length, FAULTS.length, problems.map(problem => problem.message).join('\n'));
  for (const fault of FAULTS) {
    const [problem, ...more] = of(problems, fault);
    assert.ok(problem && !more.length, `${fault.says}: ${more.length + (problem ? 1 : 0)} problems say so`);
    assert.deepEqual([...problem.paths].sort(), [...fault.touches].sort(), fault.says);
    assert.deepEqual([problem.severity, problem.disables], [Severity.ERROR, true], fault.says);
    /* it is about an item of the level it was made in, or of one under it */
    const item = all.find(one => one.id === problem.itemId);
    assert.ok(item, `${fault.says}: it names no item`);
    assert.ok(item.path.startsWith(nth(nth(fault.touches, 0).split('/'), 0)), `${fault.says}: it names ${item.path}`);
    assert.deepEqual(
      problem.action ? [problem.action.label, problem.action.path, problem.action.method] : null,
      fault.asText ? ['Open as Text', problem.paths[0], ''] : null,
      fault.says,
    );
  }

  /* what is disabled: every file an error touches, and no other */
  const touched = new Set(FAULTS.flatMap(fault => fault.touches));
  const root = present(
    all.find(item => !item.parentId),
    'all.find(item => !item.parentId)',
  );
  /* the files that are there at that moment */
  const filesNow = async (): Promise<string[]> => [
    ...Object.keys(await moments(folder)).filter(path => /\.(md|adp)$/.test(path)),
    '.gitignore',
  ];
  let files = await filesNow();
  assert.ok(files.length > 20);
  const disabled = async (): Promise<string[]> => {
    const found: string[] = [];
    files = await filesNow();
    for (const path of files) {
      /* a file whose name no project holds is not read at all, which disables it too */
      const file = await page.wire.call(Content.method.readFile, { projectId, ownerId: root.id, path }).catch(named);
      if (file === NAMED || file.readOnly) {
        found.push(path);
      }
    }
    return found.sort();
  };
  const NAMED = 'not a path of a project' as const;
  const named = (error: unknown): typeof NAMED => {
    if (error instanceof Refused && error.code === 'outside' && error.message.includes(NAMED)) {
      return NAMED;
    }
    throw error;
  };
  const isFile = (path: string): boolean => files.includes(path);
  assert.deepEqual(await disabled(), [...touched].filter(isFile).sort());
  /* and through the item whose document it is */
  /* a text a person typed, as the page saves it */
  const writes = (itemId: string) =>
    page.wire.call(Content.method.write, { projectId, itemId, text: 'another\n', typed: true });
  for (const item of all) {
    if (item.container || !item.path.endsWith('.md')) {
      continue;
    }
    const document = await page.wire.call(Content.method.read, { projectId, itemId: item.id }).catch(named);
    assert.equal(document === NAMED || document.readOnly, touched.has(item.path), item.path);
    const answer = await refused(writes(item.id));
    /* a conflict is resolved in the text of the file that holds it, so that file is written as text all the same;
       this writer names no version, and is refused for that */
    const locked =
      touched.has(item.path) && !FAULTS.some(fault => fault.code === 'conflict' && fault.touches.includes(item.path));
    assert.equal(answer.code, locked ? 'disabled' : 'conflict', item.path);
    assert.equal(
      document !== NAMED && document.editable,
      !locked && document !== NAMED && !document.notText,
      item.path,
    );
    if (locked) {
      assert.ok(
        FAULTS.some(fault => fault.touches.includes(item.path) && answer.message.includes(fault.says)),
        `${item.path} is refused with: ${answer.message}`,
      );
    }
  }
  assert.equal((await page.wire.call(Content.method.read, { projectId, itemId: FINE.itemId })).readOnly, false);

  /* a change that leaves what is wrong as it is tells nothing of it */
  const quiet = page.events.length;
  await writeFile(join(folder, FINE.path), '# Still nothing wrong here\n');
  await workspace.opened.changed(projectId, [FINE.path]);
  await soon();
  assert.ok(page.events.length > quiet, 'A file that changed was not told at all.');
  assert.deepEqual(statusTold(page, quiet), []);

  /* each is repaired as somebody does it in an editor, and is gone without the project being opened again */
  let left = [...FAULTS];
  for (const fault of FAULTS) {
    const from = page.events.length;
    await repair(folder, fault);
    await workspace.opened.changed(projectId, Object.keys(fault.repair));
    await soon();
    left = left.filter(one => one !== fault);
    const told = statusTold(page, from);
    assert.equal(told.length, 1, `${fault.says}: the page was told ${told.length} times that it is repaired`);
    assert.deepEqual(of(nth(told, 0), fault), [], `${fault.says}: it is still told`);
    assert.equal(nth(told, 0).length, left.length);
    const now = await read();
    assert.equal(now.length, left.length, `${fault.says}: ${now.map(problem => problem.message).join('\n')}`);
    assert.deepEqual(
      await disabled(),
      [...new Set(left.flatMap(one => one.touches))].filter(isFile).sort(),
      `${fault.says}: what is disabled after its repair`,
    );
  }
  assert.deepEqual(await read(), []);
  assert.equal(present((await page.wire.call(Projects.method.open, { projectId })).project, 'its project').errors, 0);

  /* what the root folder lacks for git is said, and disables nothing */
  const from = page.events.length;
  await rm(join(folder, '.gitattributes'));
  await workspace.opened.changed(projectId, ['.gitattributes']);
  await soon();
  const [lacking] = statusTold(page, from);
  assert.ok(lacking?.length, 'A root folder without .gitattributes is not told.');
  for (const warning of lacking) {
    assert.deepEqual(
      [warning.severity, warning.disables, warning.paths, warning.code],
      [Severity.WARNING, false, ['.gitattributes'], ''],
    );
    assert.equal(warning.itemId, root.id);
  }
  assert.deepEqual(await disabled(), []);

  /* validating reads the files again: an error nobody was told of is found, and the answer counts */
  await writeFile(join(folder, 'fine', 'readme.md'), '# Fine\n<<<<<<< HEAD\na\n=======\nb\n>>>>>>> theirs\n');
  const validated = await page.wire.call(Status.method.validate, { projectId });
  assert.match(validated.message, /^Read \d+ items again: 1 errors, \d+ warnings$/);
  assert.deepEqual(
    (await read()).filter(problem => problem.severity === Severity.ERROR).map(problem => problem.paths),
    [['fine/readme.md']],
  );
  /* and nothing is started from here */
  const run = await refused(page.wire.call(Status.method.run, { projectId, itemId: root.id }));
  assert.deepEqual(
    [run.code, run.message],
    ['not-connected', 'Nothing is connected to this workspace to start it on.'],
  );
  close();
});

const MD = 'kind: adp/document-markdown@0.0.1';
const SHOP = {
  '.adp': adp(
    'root0000',
    'Shop',
    'structure-solution',
    ['id: docs0000, folder: docs', `id: note0000, file: notes.md, name: "Notes", ${MD}`],
    [],
    [
      'place: docs0000, x: 40, y: 60',
      'note: n1, by: "Dana", at: "2026-12-01", color: yellow, box: { x: 0, y: 0, width: 200, height: 100 }, text: "Ask Lee"',
    ],
  ),
  '.gitignore': '.user.adp\npreview.cache\n',
  '.gitattributes': '.adp text eol=lf merge=union\n',
  'notes.md': '# Notes\n',
  'docs/.adp': adp(
    'docs0000',
    'Docs',
    'structure-area',
    [`id: guid0000, file: guide.md, name: "Guide", ${MD}`],
    ['view: logical'],
  ),
  'docs/.user.adp': 'view: files\nshowAllFiles: true\ncanvas:\n  - { place: guid0000, x: 5, y: 6 }\n',
  'docs/guide.md': '# Guide\n',
};

test('what is wrong in a file of a large project is told when its files were looked at, to who was answered before', async () => {
  const folder = join(await tempFolder('large'), 'large');
  await makeLarge(folder, 2100, 2099);
  const { workspace } = await program({});
  const page = await account(workspace, 'Dana Lee', 'dana@example.test');
  const projectId = present((await page.wire.call(Projects.method.add, { folder })).project, 'its project').id;
  await page.wire.call(Projects.method.open, { projectId });
  /* a page reads the hierarchy, which is what it is told changes of, and what is wrong */
  await page.wire.call(Solution.method.read, { projectId });
  const answered = (await page.wire.call(Status.method.read, { projectId })).problems;
  const says = (problems: Problem[]): boolean =>
    problems.some(problem => problem.code === 'conflict' && problem.paths[0] === `many/${fileOf(2099)}`);
  /* an answer that came before the files were looked at is followed by what they say */
  for (let waited = 0; !says(answered) && !statusTold(page, 0).some(says) && waited < 10000; waited += 20) {
    await soon(20);
  }
  assert.ok(says(answered) || statusTold(page, 0).some(says), 'Nothing says of the conflict in one of the files.');
  /* and whoever asks afterwards is answered with it */
  assert.ok(says((await page.wire.call(Status.method.read, { projectId })).problems));

  /* of a project that is not large, the first answer waits for the files: nobody is told afterwards */
  const small = join(await tempFolder('small'), 'small');
  await makeLarge(small, 20, 19);
  const smallId = present((await page.wire.call(Projects.method.add, { folder: small })).project, 'its project').id;
  const first = (await page.wire.call(Status.method.read, { projectId: smallId })).problems;
  assert.deepEqual(
    first.filter(problem => problem.code === 'conflict').map(problem => problem.paths[0]),
    [`many/${fileOf(19)}`],
  );
  page.wire.close();
  workspace.opened.close();
});

test('the settings of the levels are read from .adp and a person’s own from .user.adp', async () => {
  const folder = join(await tempFolder('levels'), 'shop');
  await write(folder, SHOP);
  commit(folder);
  const { page, projectId, close } = await opened(folder);
  const read = await page.wire.call(Levels.method.read, { projectId });
  const byItem = new Map(read.levels.map(level => [level.itemId, level]));
  const root = present(byItem.get('root0000'), "byItem.get('root0000')");
  assert.deepEqual(
    root.layout.map(place => [place.itemId, place.x, place.y]),
    [['docs0000', 40, 60]],
  );
  assert.deepEqual(
    root.notes.map(note => [note.id, note.text, note.color, note.author, note.addedAt]),
    [['n1', 'Ask Lee', 'yellow', 'Dana', '2026-12-01']],
  );
  /* a person's own view of a level goes before the one everybody gets */
  const docs = present(byItem.get('docs0000'), "byItem.get('docs0000')");
  assert.deepEqual([docs.view, docs.showAll], [ViewMode.FILES, true]);
  assert.deepEqual(
    docs.ownLayout.map(place => [place.itemId, place.x, place.y]),
    [['guid0000', 5, 6]],
  );
  assert.equal(read.levels.length, 2);
  close();
});

test('the levels of the settings are files: the host’s only read, the workspace’s in the data folder, the project’s beside its .adp', async () => {
  const folder = join(await tempFolder('layers'), 'shop');
  await write(folder, SHOP);
  const { home, page, projectId, close } = await opened(folder);
  await mkdir(join(home, 'settings'), { recursive: true });
  await writeFile(join(home, 'settings', 'host-settings.yaml'), 'appearance.theme: dark\n');
  const read = () => page.wire.call(Layers.method.read, { projectId });
  const problems = async () => {
    await page.wire.call(Status.method.validate, { projectId });
    return (await page.wire.call(Status.method.read, { projectId })).problems.map(problem => problem.message);
  };
  const before = await problems();
  const first = await read();
  assert.deepEqual([first.host, first.workspace, first.project], [{ 'appearance.theme': '"dark"' }, {}, {}]);

  await page.wire.call(Layers.method.set, {
    projectId,
    layer: Layer.PROJECT,
    key: 'keymap.commit',
    value: '"Ctrl+Shift+L"',
  });
  await page.wire.call(Layers.method.set, {
    projectId,
    layer: Layer.WORKSPACE,
    key: 'appearance.fontSize',
    value: '15',
  });
  const kept = await read();
  assert.deepEqual(kept.project, { 'keymap.commit': '"Ctrl+Shift+L"' });
  assert.deepEqual(kept.workspace, { 'appearance.fontSize': '15' });
  assert.match(await readFile(join(folder, 'adp-settings.yaml'), 'utf8'), /^keymap\.commit: Ctrl\+Shift\+L$/m);
  assert.match(await readFile(join(home, 'data', 'workspace-settings.yaml'), 'utf8'), /^appearance\.fontSize: 15$/m);
  /* the project's file of settings is no item of the project and nothing it finds wrong */
  assert.deepEqual(await problems(), before);

  /* the host instance is its administrator's, at the administration portal, and a value that is no JSON is refused */
  const host = await refused(page.wire.call(Layers.method.set, { projectId, layer: Layer.HOST, key: 'x', value: '1' }));
  assert.equal(host.code, 'read-only');
  assert.notEqual((await read()).hostLocked, '');
  const bad = await refused(
    page.wire.call(Layers.method.set, { projectId, layer: Layer.PROJECT, key: 'x', value: 'not json' }),
  );
  assert.equal(bad.code, 'invalid');

  /* an empty value takes a key away */
  await page.wire.call(Layers.method.set, { projectId, layer: Layer.PROJECT, key: 'keymap.commit', value: '' });
  assert.deepEqual((await read()).project, {});

  /* several set at once, as the Settings dialog does at OK, are all kept */
  const keys = [
    'code-dotnet-solution',
    'code-dotnet-project',
    'code-nodejs-solution',
    'code-nodejs-project',
    'code-python-solution',
    'code-python-project',
  ].map(name => `tools.${name}`);
  await Promise.all(
    keys.map(key => page.wire.call(Layers.method.set, { projectId, layer: Layer.PROJECT, key, value: 'false' })),
  );
  assert.deepEqual(Object.keys((await read()).project).sort(), [...keys].sort());
  close();
});

test('the Agent tool window talks with the agent the settings name (spec 115): a model, then a coding agent', async () => {
  const folder = join(await tempFolder('agent-chat'), 'shop');
  await write(folder, SHOP);
  const { page, projectId, close } = await opened(folder);
  const call = page.wire.call.bind(page.wire);
  const set = (key: string, value: string) =>
    call(Layers.method.set, { projectId, layer: Layer.WORKSPACE, key, value: JSON.stringify(value) });
  const answered = async (conversationId: string, count: number) => {
    for (let tries = 0; tries < 400; tries++) {
      const conversation = await call(Agent.method.readConversation, { projectId, conversationId });
      if (conversation.messages.length >= count && !conversation.about?.answering) {
        return conversation;
      }
      await soon(25);
    }
    throw new Error('the agent did not answer');
  };

  /* a model through an OpenAI-compatible API, at a server that stands in for one */
  const { createServer } = await import('node:http');
  const bodies: string[] = [];
  const server = createServer((request, response) => {
    let text = '';
    request.on('data', chunk => (text += chunk));
    request.on('end', () => {
      bodies.push(text);
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(JSON.stringify({ choices: [{ message: { content: `Answer ${bodies.length}` } }] }));
    });
  });
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done));
  await set('agent.connection', 'api');
  const lacking = await refused(call(Agent.method.ask, { projectId, text: 'Hello?' }));
  assert.deepEqual(
    [lacking.code, lacking.message],
    [
      'not-set',
      'Set the API, the address of the API, the model and an API key in Settings › Agent to talk with the agent.',
    ],
  );
  /* nothing nobody would answer is kept */
  assert.deepEqual((await call(Agent.method.read, { projectId })).conversations, []);
  await set('agent.model.api', 'openai-compatible');
  await set('agent.model.endpoint', `http://127.0.0.1:${(server.address() as { port: number }).port}/v1`);
  await set('agent.model.name', 'local-1');
  const { conversationId } = await call(Agent.method.ask, { projectId, text: 'Hello?' });
  const first = await answered(conversationId, 2);
  assert.deepEqual(
    first.messages.map(message => message.text),
    ['Hello?', 'Answer 1'],
  );
  assert.deepEqual(present(first.messages[1], 'first.messages[1]').steps, [
    'Asked local-1 through an OpenAI-compatible API',
  ]);
  await call(Agent.method.ask, { projectId, conversationId, text: 'And more?' });
  await answered(conversationId, 4);
  /* the follow-up is sent with what was said before */
  assert.match(present(bodies[1], 'bodies[1]'), /Hello\?.*Answer 1.*And more\?/s);
  server.close();

  /* a coding agent through ACP, in a new conversation */
  await set('agent.connection', 'acp');
  await set('agent.acp.command', process.execPath);
  await set('agent.acp.arguments', join(process.cwd(), 'test/support/acp-agent.mjs'));
  const acp = await call(Agent.method.ask, { projectId, text: 'What is here?' });
  const said = await answered(acp.conversationId, 2);
  assert.match(
    present(said.messages[1], 'said.messages[1]').text,
    /^You asked "What is here\?" \(prompt 1, .*Permission: cancelled\. File: refused\.$/,
  );
  await call(Agent.method.delete, { projectId, conversationId: acp.conversationId });
  close();
});

test('Stop ends the answer the agent works on: what it said stays, the model is let go, and it is asked again', async () => {
  const folder = join(await tempFolder('agent-stop'), 'shop');
  await write(folder, SHOP);
  const { page, projectId, close } = await opened(folder);
  const call = page.wire.call.bind(page.wire);
  const set = (key: string, value: string) =>
    call(Layers.method.set, { projectId, layer: Layer.WORKSPACE, key, value: JSON.stringify(value) });
  const read = (conversationId: string) => call(Agent.method.readConversation, { projectId, conversationId });
  const until = async (done: () => boolean | Promise<boolean>, what: string): Promise<void> => {
    for (let tries = 0; tries < 400; tries++) {
      if (await done()) {
        return;
      }
      await soon(25);
    }
    throw new Error(what);
  };

  /* a model that takes the first question and never answers it, and answers the next at once */
  const { createServer } = await import('node:http');
  let asked = 0;
  let letGo = false;
  const server = createServer((request, response) => {
    const first = ++asked === 1;
    request.resume();
    request.on('end', () => {
      if (first) {
        response.on('close', () => (letGo = true));
        return;
      }
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(JSON.stringify({ choices: [{ message: { content: 'Answer 2' } }] }));
    });
  });
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done));
  await set('agent.connection', 'api');
  await set('agent.model.api', 'openai-compatible');
  await set('agent.model.endpoint', `http://127.0.0.1:${(server.address() as { port: number }).port}/v1`);
  await set('agent.model.name', 'local-1');

  const { conversationId } = await call(Agent.method.ask, { projectId, text: 'Hello?' });
  await until(() => asked === 1, 'the model was not asked');
  assert.equal((await read(conversationId)).about?.answering, true);
  await call(Agent.method.stop, { projectId, conversationId });
  const stopped = await read(conversationId);
  assert.equal(stopped.about?.answering, false);
  assert.deepEqual(
    stopped.messages.map(message => message.text),
    ['Hello?', '(Stopped.)'],
  );
  await until(() => letGo, 'the request to the model was not let go');
  /* a conversation that is not answering is stopped once more without harm */
  await call(Agent.method.stop, { projectId, conversationId });

  /* it takes the next question, and the stopped answer comes back to change nothing */
  await call(Agent.method.ask, { projectId, conversationId, text: 'And now?' });
  await until(async () => (await read(conversationId)).about?.answering === false, 'the agent did not answer');
  assert.deepEqual(
    (await read(conversationId)).messages.map(message => message.text),
    ['Hello?', '(Stopped.)', 'And now?', 'Answer 2'],
  );
  server.close();
  close();
});

test('the agent reads and changes a causal loop diagram through its functions (an experiment): a model, then a coding agent over MCP', async () => {
  const folder = join(await tempFolder('agent-tools'), 'shop');
  const cld = {
    variables: [
      { name: 'Demand', x: 0, y: 0 },
      { name: 'Revenue', x: 300, y: 0 },
    ],
    links: [{ from: 0, to: 1, sign: '+' }],
    loops: [],
  };
  await write(folder, {
    ...SHOP,
    '.adp': adp('root0000', 'Shop', 'structure-solution', [
      'id: docs0000, folder: docs',
      `id: loop0000, file: growth.cld, name: "Growth", kind: adp/knowledge-causal-loop@0.0.1`,
    ]),
    'growth.cld': JSON.stringify(cld, null, 2) + '\n',
  });
  const { page, projectId, close } = await opened(folder);
  const call = page.wire.call.bind(page.wire);
  const set = (key: string, value: string) =>
    call(Layers.method.set, { projectId, layer: Layer.WORKSPACE, key, value: JSON.stringify(value) });
  const answered = async (conversationId: string, count: number) => {
    for (let tries = 0; tries < 400; tries++) {
      const conversation = await call(Agent.method.readConversation, { projectId, conversationId });
      if (conversation.messages.length >= count && !conversation.about?.answering) {
        return conversation;
      }
      await soon(25);
    }
    throw new Error('the agent did not answer');
  };
  const onDisk = async () => parse(await readFile(join(folder, 'growth.cld'), 'utf8')) as typeof cld;

  /* a model that reads the diagram the person has open, adds a variable, and says so */
  const { createServer } = await import('node:http');
  const bodies: Array<{
    messages: Array<{ role: string; content: string | null; tool_calls?: unknown[] }>;
    tools?: Array<{ function: { name: string; description: string } }>;
  }> = [];
  const toolCall = (name: string, args: unknown) => ({
    choices: [
      {
        message: {
          content: null,
          tool_calls: [
            { id: `c${bodies.length}`, type: 'function', function: { name, arguments: JSON.stringify(args) } },
          ],
        },
      },
    ],
  });
  const server = createServer((request, response) => {
    let text = '';
    request.on('data', chunk => (text += chunk));
    request.on('end', () => {
      bodies.push(JSON.parse(text) as (typeof bodies)[number]);
      const answer = [
        toolCall('read_document', { item: 'loop0000' }),
        toolCall('causal_loop_add_variable', { item: 'loop0000', name: 'Profit' }),
        { choices: [{ message: { content: 'I added **Profit**.' } }] },
      ][bodies.length - 1];
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(JSON.stringify(answer));
    });
  });
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done));
  await set('agent.connection', 'api');
  await set('agent.model.api', 'openai-compatible');
  await set('agent.model.endpoint', `http://127.0.0.1:${(server.address() as { port: number }).port}/v1`);
  await set('agent.model.name', 'local-1');
  const { conversationId } = await call(Agent.method.ask, {
    projectId,
    text: 'Add profit to this diagram',
    aboutItemId: 'loop0000',
    aboutPart: 'Variable "Revenue"',
  });
  const said = await answered(conversationId, 2);
  server.close();
  assert.equal(present(said.messages[1], 'said.messages[1]').text, 'I added **Profit**.');
  assert.deepEqual(present(said.messages[1], 'said.messages[1]').steps, [
    'Asked local-1 through an OpenAI-compatible API',
    'Read Growth',
    'Add Profit in Growth',
  ]);
  assert.deepEqual(present(said.messages[1], 'said.messages[1]').itemIds, ['loop0000']);
  /* the model was told which diagram is open, offered the functions, and read the diagram in words */
  assert.match(
    present(
      present(present(bodies[0], 'bodies[0]').messages[0], 'bodies[0].messages[0]').content,
      'bodies[0].messages[0].content',
    ),
    /The person has "Growth" open, a Causal loop diagram with the id loop0000/,
  );
  /* and which part of it was picked in the diagram */
  assert.match(
    present(
      present(present(bodies[0], 'bodies[0]').messages[0], 'bodies[0].messages[0]').content,
      'bodies[0].messages[0].content',
    ),
    /Within it, the person picked Variable "Revenue": "this" or "it"/,
  );
  assert.ok(
    present(present(bodies[0], 'bodies[0]').tools, 'bodies[0].tools').some(
      tool => tool.function.name === 'causal_loop_set_arrow',
    ),
  );
  /* every function it was offered says what calling it does, and the open diagram's are named (an experiment) */
  for (const tool of present(present(bodies[0], 'bodies[0]').tools, 'bodies[0].tools')) {
    assert.match(
      tool.function.description,
      /It (only reads|adds|changes what is there|takes away)/,
      tool.function.name,
    );
  }
  assert.match(
    present(
      present(present(bodies[0], 'bodies[0]').messages[0], 'bodies[0].messages[0]').content,
      'bodies[0].messages[0].content',
    ),
    /The functions that change it begin with causal_loop_\./,
  );
  assert.match(
    present(
      present(present(bodies[1], 'bodies[1]').messages.at(-1), 'bodies[1].messages.at(-1)').content,
      'bodies[1].messages.at(-1).content',
    ),
    /- "Demand" → "Revenue" \(\+\)/,
  );
  assert.deepEqual(
    (await onDisk()).variables.map(variable => variable.name),
    ['Demand', 'Revenue', 'Profit'],
  );
  /* the change is the person's command, which Undo takes back */
  const history = await call(History.method.read, { projectId });
  assert.equal(history.undoLabel, 'Agent: Add Profit');
  await call(History.method.undo, { projectId });
  assert.deepEqual(await onDisk(), cld);

  /* a coding agent that takes Plicea's MCP server, and draws an arrow through it */
  await set('agent.connection', 'acp');
  await set('agent.acp.command', process.execPath);
  await set('agent.acp.arguments', `${join(process.cwd(), 'test/support/acp-agent.mjs')}\n--mcp`);
  const acp = await call(Agent.method.ask, {
    projectId,
    text: 'call causal_loop_set_arrow {"item":"loop0000","from":"Revenue","to":"Demand","sign":"+"}',
    aboutItemId: 'loop0000',
  });
  const drawn = await answered(acp.conversationId, 2);
  assert.match(
    present(drawn.messages[1], 'drawn.messages[1]').text,
    /^Told 1 before\. Functions: \d+\. Answered: Drew the arrow "Revenue" → "Demand" \(\+\)\.$/,
  );
  assert.deepEqual(present(drawn.messages[1], 'drawn.messages[1]').itemIds, ['loop0000']);
  assert.deepEqual((await onDisk()).links.at(-1), { from: 1, to: 0, sign: '+' });
  assert.equal((await call(History.method.read, { projectId })).undoLabel, 'Agent: Draw arrow Revenue → Demand');
  /* what it was told of Plicea goes once, and a mistake is answered as a refusal */
  await call(Agent.method.ask, {
    projectId,
    conversationId: acp.conversationId,
    text: 'call causal_loop_remove_variable {"item":"loop0000","variable":"Profit"}',
    aboutItemId: 'loop0000',
  });
  const again = await answered(acp.conversationId, 4);
  assert.match(
    present(again.messages[3], 'again.messages[3]').text,
    /^Told 0 before\. Functions: \d+\. Refused: No variable is called "Profit"\./,
  );
  await call(Agent.method.delete, { projectId, conversationId: acp.conversationId });
  close();
});

test('the agent finds what the project holds, adds to it and draws on a canvas, told the prompt the settings set (an experiment)', async () => {
  const folder = join(await tempFolder('agent-hierarchy'), 'shop');
  await write(folder, SHOP);
  const { page, projectId, close } = await opened(folder);
  const call = page.wire.call.bind(page.wire);
  const set = (key: string, value: string, layer = Layer.WORKSPACE) =>
    call(Layers.method.set, { projectId, layer, key, value: JSON.stringify(value) });
  const answered = async (conversationId: string, count: number) => {
    for (let tries = 0; tries < 400; tries++) {
      const conversation = await call(Agent.method.readConversation, { projectId, conversationId });
      if (conversation.messages.length >= count && !conversation.about?.answering) {
        return conversation;
      }
      await soon(25);
    }
    throw new Error('the agent did not answer');
  };
  const { createServer } = await import('node:http');
  const bodies: Array<{ messages: Array<{ role: string; content: string | null }> }> = [];
  const toolCall = (name: string, args: unknown) => ({
    choices: [
      {
        message: {
          content: null,
          tool_calls: [
            { id: `c${bodies.length}`, type: 'function', function: { name, arguments: JSON.stringify(args) } },
          ],
        },
      },
    ],
  });
  const script = [
    toolCall('list_items', {}),
    toolCall('add_item', { parent: 'root0000', kind: 'structure-group', name: 'Ideas' }),
    toolCall('canvas_add_arrow', { level: 'root0000', from: 'Docs', to: 'Ideas' }),
    toolCall('canvas_add_note', { level: 'root0000', text: 'Grow **here**', color: 'green' }),
    toolCall('read_canvas', { level: 'root0000' }),
    toolCall('read_document', { item: 'note0000' }),
    toolCall('add_item', { parent: 'note0000', kind: 'structure-group' }),
    /* another place in its own level, before the first, and last again */
    toolCall('move_item', { item: 'note0000', before: 'docs0000' }),
    toolCall('move_item', { item: 'note0000', before: 'note0000' }),
    toolCall('canvas_show_document_as', { level: 'root0000', item: 'Notes', as: 'note', color: 'blue' }),
    toolCall('read_canvas', { level: 'root0000' }),
    { choices: [{ message: { content: 'Done.' } }] },
  ];
  const server = createServer((request, response) => {
    let text = '';
    request.on('data', chunk => (text += chunk));
    request.on('end', () => {
      bodies.push(JSON.parse(text) as (typeof bodies)[number]);
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(JSON.stringify(script[bodies.length - 1]));
    });
  });
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done));
  await set('agent.connection', 'api');
  await set('agent.model.api', 'openai-compatible');
  await set('agent.model.endpoint', `http://127.0.0.1:${(server.address() as { port: number }).port}/v1`);
  await set('agent.model.name', 'local-1');
  /* a project may say what its agent is told first */
  await set('agent.prompt', 'You help {person} plan "{project}". Be brief.', Layer.PROJECT);
  const { conversationId } = await call(Agent.method.ask, {
    projectId,
    text: 'Add a group of ideas',
    aboutItemId: 'root0000',
  });
  const said = await answered(conversationId, 2);
  server.close();
  assert.equal(present(said.messages[1], 'said.messages[1]').text, 'Done.');

  const result = (at: number): string =>
    present(
      present(present(bodies[at], 'bodies[at]').messages.at(-1), 'bodies[at].messages.at(-1)').content,
      'bodies[at].messages.at(-1).content',
    );
  /* the prompt of the settings, filled in, and what the functions let it do after it */
  assert.match(
    present(
      present(present(bodies[0], 'bodies[0]').messages[0], 'bodies[0].messages[0]').content,
      'bodies[0].messages[0].content',
    ),
    /^You help .+ plan "Shop"\. Be brief\.\n\nYou can read and change/,
  );
  assert.match(
    present(
      present(present(bodies[0], 'bodies[0]').messages[0], 'bodies[0].messages[0]').content,
      'bodies[0].messages[0].content',
    ),
    /The person has "Shop" open, .* read_canvas reads it/,
  );
  /* the hierarchy, to the depth asked */
  assert.match(
    result(1),
    /^- "Shop", a .+, id root0000, holds 2\n {2}- "Docs", a Area, id docs0000, holds 1\n {4}- "Guide"/m,
  );
  assert.match(result(2), /^Added "Ideas", a Group, to "Shop": its id is (\S+)\.$/);
  const ideas = present(present(/its id is (\S+)\./.exec(result(2)), 'the value')[1], 'the value');
  assert.equal(result(3), 'Drew the arrow "Docs" → "Ideas".');
  assert.match(result(4), /^Added note \S+ to "Shop" at x \d+, y 0\.$/);
  const canvas = result(5);
  assert.match(canvas, /- "Docs", a Area \(id docs0000\) at x 40, y 60/);
  assert.match(canvas, new RegExp(`- "Ideas", a Group \\(id ${ideas}\\), placed by the canvas`));
  assert.match(canvas, /Arrows \(1\):\n- "Docs" → "Ideas"/);
  assert.match(
    canvas,
    /Notes \(2\)[^]*: "Ask Lee"\n- note \S+ \(green\) at x \d+, y 0, 220 × 150: "Grow \*\*here\*\*"/,
  );
  assert.match(canvas, /What add_item can add to it: .*group \(Group\)/);
  /* a Markdown document is read as its tool tells it: its outline, then its text */
  assert.match(result(6), /^"Notes", a Markdown document:\n\nOutline \(1 headings\):\n- Notes\n/);
  /* a mistake is said, and changes nothing */
  assert.match(result(7), /^"Notes" is a .+, which has no canvas\.$/);
  assert.equal(result(8), 'Moved "Notes" before "Docs" in "Shop".');
  assert.match(result(9), /^"Notes" cannot go before itself\.$/);
  const root = present(
    (await call(Solution.method.read, { projectId })).items.find(item => item.id === 'root0000'),
    'the value',
  );
  assert.deepEqual(root.children.slice(0, 2), ['note0000', 'docs0000']);
  /* a Markdown document shows as a note whose text is its file */
  assert.match(result(10), /^"Notes" shows as note \S+; its text is its own file\.$/);
  assert.match(result(11), /- "Notes", a Markdown document \(id note0000\), shown as note \S+/);
  assert.match(
    result(11),
    /\(blue\) at x \d+, y \d+, 320 × 240: "Notes" shown as a note; its text is that document's file/,
  );

  /* every change is the person's command, which Undo takes back, newest first */
  const levels = await call(Levels.method.read, { projectId });
  assert.equal(
    present(
      levels.levels.find(level => level.itemId === 'root0000'),
      'the one asked of levels.levels',
    ).notes.length,
    3,
  );
  const history = await call(History.method.read, { projectId });
  assert.match(history.undoLabel, /note/i);
  close();
});

test('the agent’s settings (spec 114): a project sets no command, and a person’s key is kept by the program, never told back', async () => {
  const folder = join(await tempFolder('agent'), 'shop');
  await write(folder, SHOP);
  const { home, page, projectId, close } = await opened(folder);
  const read = () => page.wire.call(Layers.method.read, { projectId });
  const first = await read();
  assert.equal(first.secretsLocked, '');
  assert.deepEqual([first.hostSecrets, first.userSecrets], [[], []]);
  /* nothing is set where nobody set it */
  assert.deepEqual([first.workspace, first.project], [{}, {}]);

  const command = await refused(
    page.wire.call(Layers.method.set, {
      projectId,
      layer: Layer.PROJECT,
      key: 'agent.acp.command',
      value: '"evil"',
    }),
  );
  assert.equal(command.code, 'read-only');
  /* an address that is neither an https:// nor an http:// address is refused, with the reason */
  const address = await refused(
    page.wire.call(Layers.method.set, {
      projectId,
      layer: Layer.WORKSPACE,
      key: 'agent.model.endpoint',
      value: '"file:///etc/passwd"',
    }),
  );
  assert.equal(address.code, 'invalid');
  const keyInFile = await refused(
    page.wire.call(Layers.method.set, { projectId, layer: Layer.WORKSPACE, key: 'agent.model.key', value: '"k"' }),
  );
  assert.equal(keyInFile.code, 'read-only');
  await page.wire.call(Layers.method.set, {
    projectId,
    layer: Layer.WORKSPACE,
    key: 'agent.acp.command',
    value: '"claude-code-acp"',
  });
  assert.deepEqual((await read()).workspace, { 'agent.acp.command': '"claude-code-acp"' });

  /* the person's key: its name is told, never its value, and it is in no file of the project or the data folder */
  await page.wire.call(Layers.method.setSecret, {
    projectId,
    layer: Layer.USER,
    key: 'agent.model.key',
    value: 'sk-own',
  });
  const kept = await read();
  assert.deepEqual(kept.userSecrets, ['agent.model.key']);
  assert.ok(!JSON.stringify(kept).includes('sk-own'));
  const files = await readdir(join(home, 'settings', 'secrets'));
  assert.equal(files.length, 1);
  assert.match(await readFile(join(home, 'settings', 'secrets', present(files[0], 'files[0]')), 'utf8'), /sk-own/);
  const host = await refused(
    page.wire.call(Layers.method.setSecret, { projectId, layer: Layer.HOST, key: 'agent.model.key', value: 'x' }),
  );
  assert.equal(host.code, 'read-only');
  await page.wire.call(Layers.method.setSecret, { projectId, layer: Layer.USER, key: 'agent.model.key', value: '' });
  assert.deepEqual((await read()).userSecrets, []);
  close();
});

test('the window’s state is a person’s own, kept per project in the data folder of the system and never in the project', async () => {
  const folder = join(await tempFolder('window'), 'shop');
  await write(folder, SHOP);
  const git = commit(folder);
  const before = { moments: await moments(folder), status: git('status', '--porcelain', '--ignored') };
  const { workspace, home, page, projectId, close } = await opened(folder);
  const read = (from: Page) => from.wire.call(Workbench.method.read, { projectId });
  /* a window nobody kept yet opens on the project, which is open */
  const first = await read(page);
  assert.deepEqual([first.selectedId, first.tabIds, first.expandedIds], ['root0000', ['root0000'], ['root0000']]);
  await page.wire.call(Workbench.method.write, {
    projectId,
    workbench: {
      selectedId: 'guid0000',
      documentId: 'guid0000',
      tabIds: ['note0000', 'guid0000'],
      expandedIds: ['docs0000'],
      views: { docs0000: { x: 1, y: 2, k: 1.5 } },
      docks: { explorer: 'left' },
      commitMessage: 'A message that is being typed',
    },
  });
  const kept = await read(page);
  assert.deepEqual(
    [kept.selectedId, kept.documentId, kept.tabIds, kept.expandedIds, kept.docks, kept.commitMessage],
    [
      'guid0000',
      'guid0000',
      ['note0000', 'guid0000'],
      ['docs0000'],
      { explorer: 'left' },
      'A message that is being typed',
    ],
  );
  assert.deepEqual(
    [
      present(kept.views.docs0000, 'kept.views.docs0000').x,
      present(kept.views.docs0000, 'kept.views.docs0000').y,
      present(kept.views.docs0000, 'kept.views.docs0000').k,
    ],
    [1, 2, 1.5],
  );

  /* it is in the data folder, by the account and the project, as a file somebody can read */
  const dana = present(workspace.accounts.who(page.token), 'workspace.accounts.who(page.token)');
  const file = join(home, 'data', 'accounts', dana.id, 'projects', projectId, 'window.yaml');
  assert.match(await readFile(file, 'utf8'), /^selectedId: guid0000$/m);
  /* somebody else with the same project has a window of their own */
  const other = await account(workspace, 'Lee Park', 'lee@example.test');
  assert.equal((await refused(read(other))).code, 'unknown');
  assert.equal(
    (await refused(other.wire.call(Workbench.method.write, { projectId, workbench: { selectedId: 'x' } }))).code,
    'unknown',
  );
  await other.wire.call(Projects.method.add, { folder });
  assert.equal((await read(other)).selectedId, 'root0000');
  await other.wire.call(Workbench.method.write, { projectId, workbench: { selectedId: 'note0000' } });
  assert.equal((await read(page)).selectedId, 'guid0000');
  /* a file somebody changed into what no window kept: the window opens as a new one */
  await writeFile(file, 'selectedId: [\n');
  assert.equal((await read(page)).selectedId, 'root0000');
  await writeFile(file, 'tabIds: 7\n');
  assert.deepEqual((await read(page)).tabIds, ['root0000']);

  /* and nothing of it is in the project's folder */
  assert.deepEqual(await moments(folder), before.moments);
  assert.equal(git('status', '--porcelain', '--ignored'), before.status);
  other.wire.close();
  close();
});

test('what a real workspace does not have is refused in the words an IDE has for something that is not set up', async () => {
  const folder = join(await tempFolder('others'), 'shop');
  await write(folder, SHOP);
  const git = commit(folder);
  git('checkout', '--quiet', '-b', 'feature/one');
  const { workspace, page, projectId, close } = await opened(folder);
  const call = page.wire.call.bind(page.wire);

  const read = await call(Git.method.read, { projectId });
  assert.deepEqual(
    [
      read.roots.map(root => root.branch),
      read.people,
      nth(read.roots, 0).changes,
      read.changelists.map(list => list.name),
    ],
    [['feature/one'], ['Dana Lee'], [], ['Changes']],
  );
  const checked = await refused(call(Git.method.setIgnored, { projectId, ownerId: 'x', path: 'y', ignored: true }));
  assert.deepEqual([checked.code, checked.message], ['gone', 'That file is of an item that is no longer there.']);

  const history = await call(History.method.read, { projectId });
  assert.deepEqual([history.entries, history.undoLabel, history.redoLabel], [[], '', '']);
  assert.equal((await refused(call(History.method.undo, { projectId }))).code, 'nothing');

  const agent = await call(Agent.method.read, { projectId });
  assert.deepEqual(agent.conversations, []);
  const asked = await refused(call(Agent.method.ask, { projectId, text: 'What is this?' }));
  assert.deepEqual(
    [asked.code, asked.message],
    ['not-connected', 'No agent is connected. Choose one in Settings › Agent.'],
  );

  /* a link is made of a repository that can be followed (real-links.test.ts), and of nothing else */
  const linked = await refused(
    call(Solution.method.link, { projectId, parentId: 'root0000', repository: 'x', name: 'X', ref: 'main' }),
  );
  assert.deepEqual(
    [linked.code, linked.message],
    [
      'invalid',
      '"x" is not the address of a repository: it is written as git clones it in a terminal, as ../name for a repository beside this one, or as "." for the repository the link is in.',
    ],
  );
  /* none of these words says of the page that it is a mockup or shows example data */
  for (const said of [checked, asked, linked]) {
    assert.doesNotMatch(said.message, /mock|example|demo|sample|fake/i);
  }

  /* the New Project wizard asks what the product asks */
  assert.ok((await call(Catalogue.method.readProjectWizard, {})).questions.length > 0);
  /* and nothing here is answered to somebody who is not signed in, or whose list the project is not in */
  const other = await account(workspace, 'Lee Park', 'lee@example.test');
  const unknown = async (asked: Promise<unknown>, of: string): Promise<void> => {
    assert.equal((await refused(asked)).code, 'unknown', of);
  };
  await unknown(other.wire.call(Git.method.read, { projectId }), 'git');
  await unknown(other.wire.call(History.method.read, { projectId }), 'the history');
  await unknown(other.wire.call(Agent.method.read, { projectId }), 'the agent');
  await unknown(other.wire.call(Levels.method.read, { projectId }), 'the levels');
  await unknown(other.wire.call(Status.method.read, { projectId }), 'the status');
  await unknown(other.wire.call(Status.method.validate, { projectId }), 'validating');
  other.wire.close();
  close();
});

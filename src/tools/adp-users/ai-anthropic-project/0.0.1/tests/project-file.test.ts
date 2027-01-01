/* A Claude project item's file names the project it shows and nothing else: a new one names none, choosing one writes
   its id and name and keeps every other line, choosing none takes both away, and the checks list what the viewer
   would not read. A tool secret, as the viewer's API key, is a secret the program keeps, and no other key is. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chosenOf, withChosen } from '../document';
import { newExampleFile } from '../disk/starter';
import { checks } from '../service/checks/checks';
import { functions } from '../service/agent/agent';
import { isSecretKey, leveledSettingOf } from '../../../../../core/storage/rules';
import { present } from '../../../../../core/platform/present';
import { standIn } from '../../../../../../test/support/stand-in';

const NEW = newExampleFile('A viewer');
const found = (text: string): readonly string[] =>
  checks(standIn<Parameters<typeof checks>[0]>({ text })) as readonly string[];

test('a new item names no project, and its file passes the checks', () => {
  assert.equal(chosenOf(NEW), null);
  assert.deepEqual(found(NEW), []);
});

test('choosing a project writes its id and name, keeps the comment, and choosing none takes both away', () => {
  const chosen = withChosen(NEW, { id: 'chan_01Hq7Zk', name: 'Planning: 2027' });
  assert.ok(chosen.startsWith('# '));
  assert.deepEqual(chosenOf(chosen), { id: 'chan_01Hq7Zk', name: 'Planning: 2027' });
  assert.deepEqual(found(chosen), []);
  const again = withChosen(chosen, { id: 'claude_proj_02', name: 'claude_proj_02' });
  assert.equal(again.match(/^project:/gm)?.length, 1);
  assert.equal(/^name:/m.test(again), false);
  assert.equal(withChosen(chosen, null), NEW);
});

test('the checks list a file that is no mapping, a project that is no text and keys the viewer does not read', () => {
  assert.equal(found('- a\n- b\n').length, 1);
  assert.match(present(found('project: 12\n')[0], "found('project: 12\\n')[0]"), /project is not a text/);
  assert.match(
    present(found('project: a\nmodel: b\n')[0], "found('project: a\\nmodel: b\\n')[0]"),
    /model is not read/,
  );
  assert.match(present(found('name: lonely\n')[0], "found('name: lonely\\n')[0]"), /no project is/);
});

test('the agent chooses a project and clears it again', () => {
  const choose = present(
    functions.find(one => one.name === 'choose_project'),
    "functions.find(one => one.name === 'choose_project')",
  );
  const clear = present(
    functions.find(one => one.name === 'clear_project'),
    "functions.find(one => one.name === 'clear_project')",
  );
  const done = choose.run(NEW, { project: 'chan_9', name: 'Ops' });
  assert.deepEqual(chosenOf(present(done.document, 'done.document')), { id: 'chan_9', name: 'Ops' });
  assert.equal(
    chosenOf(
      present(
        clear.run(present(done.document, 'done.document'), {}).document,
        "clear.run(present(done.document, 'done.document'), {}).do...",
      ),
    ),
    null,
  );
  assert.throws(() => choose.run(NEW, {}), /project is a text/);
});

test('a tool secret is kept for a person or the host instance, and no other key is a secret', () => {
  assert.equal(isSecretKey('toolSecrets.ai-anthropic-project.apiKey'), true);
  assert.deepEqual(leveledSettingOf('toolSecrets.ai-anthropic-project.apiKey')?.levels, ['host', 'user']);
  assert.equal(isSecretKey('toolSettings.ai-anthropic-project.apiKey'), false);
  assert.equal(isSecretKey('toolSecrets.ai-anthropic-project.api.key'), false);
});

test('the agent lists the threads and reads a thread as they were last kept, from the source that read them last', () => {
  const list = present(
    functions.find(one => one.name === 'list_threads'),
    "functions.find(one => one.name === 'list_threads')",
  );
  const read = present(
    functions.find(one => one.name === 'read_thread'),
    "functions.find(one => one.name === 'read_thread')",
  );
  const doc = withChosen(NEW, { id: 'proj_1', name: 'Planning' });
  assert.deepEqual(list.keeps?.(doc, {}), ['local/proj_1.json', 'compliance/proj_1.json', 'managed/proj_1.json']);
  assert.deepEqual(list.keeps(NEW, {}), []);
  const older = {
    version: 1,
    read: '2026-12-01',
    threads: [{ id: 'old', title: 'Old', state: 'ended' }],
    messages: {},
  };
  const newer = {
    version: 1,
    read: '2026-12-15',
    threads: [
      { id: 't1', title: 'Roadmap', state: 'running', updated: '2026-12-15T10:00:00Z' },
      { id: 't2', title: 'Budget', state: 'idle' },
    ],
    messages: {
      t1: {
        read: 'm3',
        items: [
          { id: 'm1', role: 'user', parts: [{ kind: 'text', text: 'Plan it' }] },
          { id: 'm2', role: 'assistant', parts: [{ kind: 'tool', name: 'search', input: '{\n  "q": "x"\n}' }] },
          {
            id: 'm3',
            role: 'tool',
            parts: [{ kind: 'tool', name: 'result', input: '', result: 'found', failed: true }],
          },
        ],
      },
    },
  };
  const kept = {
    'local/proj_1.json': JSON.stringify(older),
    'compliance/proj_1.json': JSON.stringify(newer),
    'managed/proj_1.json': null,
  };
  assert.equal(
    list.run(doc, {}, { kept }).said,
    '- Roadmap (id t1, running, 2026-12-15T10:00:00Z)\n- Budget (id t2, idle)',
  );
  assert.equal(list.run(doc, { state: 'idle' }, { kept }).said, '- Budget (id t2, idle)');
  assert.equal(list.run(doc, { limit: 1 }, { kept }).said.split('\n').length, 1);
  assert.equal(
    read.run(doc, { thread: 't1', last: 2 }, { kept }).said,
    'Claude: [tool search: { "q": "x" }]\n\nTool: [tool failed: found]',
  );
  assert.match(read.run(doc, { thread: 't2' }, { kept }).said, /not read yet/);
  assert.throws(() => read.run(doc, { thread: 'nope' }, { kept }), /no thread nope/);
  assert.throws(() => list.run(doc, {}, { kept: {} }), /Nothing of "Planning" was read yet/);
  assert.throws(() => list.run(NEW, {}, { kept }), /shows no Claude project/);
  assert.equal(list.run(doc, {}, { kept }).document, undefined);
});

test('a source in the file is a warning: each person reads with the source their own settings choose', () => {
  const [said] = found('project: proj_1\nsource: compliance\n');
  assert.match(present(said, 'said'), /^source is not read: the source is chosen in the tool’s settings/);
  assert.equal(typeof said, 'string');
});

test('a name of any kind is written as a text, and read back as it was', () => {
  for (const name of [
    '2027',
    '1.5',
    '2027-01-01',
    'true',
    'No',
    'null',
    'Plan #3',
    'say "hi" \\ there',
    "it's",
    '- a',
    '$& x',
    'Plain name',
  ]) {
    const chosen = withChosen(withChosen(NEW, { id: 'p1', name: 'Before' }), { id: '123', name });
    assert.deepEqual(chosenOf(chosen), { id: '123', name });
    assert.deepEqual(found(chosen), [], chosen);
  }
  assert.deepEqual(chosenOf("project: 'a''b' # why\nname: Plain # why\n"), { id: "a'b", name: 'Plain' });
});

/* A Claude project item's file names the project it shows and nothing else: a new one names none, choosing one writes
   its id and name and keeps every other line, choosing none takes both away, and the checks list what the viewer
   would not read. A tool secret, as the viewer's API key, is a secret the program keeps, and no other key is. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chosenOf, withChosen } from '../document';
import { starter } from '../disk/starter';
import { checks } from '../service/checks/checks';
import { functions } from '../service/agent/agent';
import { isSecretKey, levelledSettingOf } from '../../../../core/storage/rules';

const NEW = starter('A viewer');
const found = (text: string): readonly string[] =>
  checks({ text } as Parameters<typeof checks>[0]) as readonly string[];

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
  assert.match(found('project: 12\n')[0]!, /project is not a text/);
  assert.match(found('project: a\nmodel: b\n')[0]!, /model is not read/);
  assert.match(found('name: lonely\n')[0]!, /no project is/);
});

test('the agent chooses a project and clears it again', () => {
  const choose = functions.find(one => one.name === 'choose_project')!;
  const clear = functions.find(one => one.name === 'clear_project')!;
  const done = choose.run(NEW, { project: 'chan_9', name: 'Ops' });
  assert.deepEqual(chosenOf(done.document!), { id: 'chan_9', name: 'Ops' });
  assert.equal(chosenOf(clear.run(done.document!, {}).document!), null);
  assert.throws(() => choose.run(NEW, {}), /project is a text/);
});

test('a tool secret is kept for a person or the host instance, and no other key is a secret', () => {
  assert.equal(isSecretKey('toolSecrets.claudeproject.apiKey'), true);
  assert.deepEqual(levelledSettingOf('toolSecrets.claudeproject.apiKey')?.levels, ['host', 'user']);
  assert.equal(isSecretKey('toolSettings.claudeproject.apiKey'), false);
  assert.equal(isSecretKey('toolSecrets.claudeproject.api.key'), false);
});

/* What a tool's page asks its own service (etalii.adp spec 119, part A, contracts/tool-calls.md): a call its service
   declares, for an item of its kind, with the arguments it says it takes and nothing else; what it keeps is the
   person's own, under the tool's folder of the data folder; what it pushes reaches the pages that listen for it. */
import '../support/with-test-tools';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { REMOTE_LIMIT_MS } from '../../src/core/storage/backend';
import { Tools } from '../../src/core/storage/gen/adp/storage/v1/tools_pb';
import type { Link } from '../../src/core/storage/link';
import { ToolsStore } from '../../src/core/storage/stores/tools';
import { keptNameRefused } from '../../src/core/platform/service/tool-call';
import { named, refused } from './support';
import { page, until, withNotes } from '../support/stores';
import { standIn } from '../support/stand-in';

test('a call of a tool is answered for an item of its kind, keeps data and tells the pages', async () => {
  const { project } = await page(await withNotes());
  const notes = named(project, 'Readings');
  const heard: unknown[] = [];
  const stop = project.tools.on('adp/test-note', 'said', body => heard.push(body));
  const answer = await project.tools.call<{ text: string; kept: string; secret: boolean; setting: unknown }>(
    notes.id,
    'echo',
    { text: 'hello' },
  );
  assert.equal(answer.text, 'hello');
  assert.equal(answer.kept, 'hello');
  assert.equal(answer.secret, false);
  assert.equal(answer.setting, null);
  await until(() => heard.length === 1, 'the page was not told what the tool pushed');
  assert.deepEqual(heard[0], { text: 'hello' });
  stop();
});

test('a call that is not declared, or with arguments that do not fit, is refused with a sentence', async () => {
  const { project } = await page(await withNotes());
  const notes = named(project, 'Readings');
  const unknown = await refused(project.tools.call(notes.id, 'nothing', {}));
  assert.match(unknown.message, /answers no call named nothing/);
  const missing = await refused(project.tools.call(notes.id, 'echo', {}));
  assert.match(missing.message, /Say back/);
  const wrong = await refused(project.tools.call(notes.id, 'echo', { text: 5 }));
  assert.match(wrong.message, /Say back/);
  const more = await refused(project.tools.call(notes.id, 'echo', { text: 'x', other: true }));
  assert.match(more.message, /Say back/);
});

test('kept data is named by plain parts of a path, never one that leads out', () => {
  assert.equal(keptNameRefused('a/b.json'), undefined);
  assert.equal(keptNameRefused('project-1/kept_2.json'), undefined);
  for (const name of ['', '../x', 'a/../b', '/abs', 'a//b', 'a\\b', '.', 'a/..']) {
    assert.ok(keptNameRefused(name), `${JSON.stringify(name)} was taken`);
  }
});

test('a call that builds or tests for minutes is waited for, not given up after a few seconds', async () => {
  const limits: Array<{ method: string; limitMs: number | undefined }> = [];
  const link = standIn<Link>({
    listen: () => undefined,
    of:
      (_projectId: string, _reading = false, limitMs?: number) =>
      (method: { name: string }) => {
        limits.push({ method: method.name, limitMs });
        return Promise.resolve({ answer: '{}' });
      },
  });
  await new ToolsStore(link, 'project').call('item', 'build', {});
  assert.deepEqual(limits, [{ method: Tools.method.call.name, limitMs: REMOTE_LIMIT_MS }]);
});

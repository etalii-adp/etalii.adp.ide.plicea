/* The tabs of the Console tool window: what is run again takes its tab again, a pinned one keeps what it shows, two
   outputs stand side by side, and what this page did not start does not take the place of what a person reads. */
import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import type { PageReach } from '../../../../../core/client/portal/tool/kit';
import type { ConsoleTold } from '../public';
import { KEPT_LINES } from '../public';
import {
  answered,
  begin,
  close,
  end,
  forget,
  leave,
  pin,
  shown,
  split,
  splits,
  told,
  unsplit,
  write,
} from '../client/outputs';
import { reachOf } from '../client/reach';
import { standIn } from '../../../../../../test/support/stand-in';

const item = { id: 'grid', name: 'Atlas.Grid' };
let windows: string[] = [];
beforeEach(() => {
  forget();
  windows = [];
  reachOf(
    standIn<PageReach>({
      own: () => ({ read: () => undefined, changed: () => undefined }),
      model: { root: () => ({ id: 'root' }), byId: (id: string) => (id === item.id ? item : undefined) },
      windows: { offered: () => true, show: (id: string) => void windows.push(id) },
      project: () => ({ tools: { call: () => Promise.resolve(undefined) } }),
    }),
  );
});
const says = (id: string, key: string, lines: readonly string[], more: Partial<ConsoleTold['about']> = {}, at = 0) =>
  ({
    about: { id, item: item.id, key, label: key, state: 'running', ...more },
    at,
    lines: lines.map(text => ({ text, err: false })),
  }) satisfies ConsoleTold;
const titles = () => shown().panes.map(pane => pane.tabs.map(tab => shown().outputs.get(tab)?.title));
const linesOf = (tab?: number) =>
  (shown().outputs.get(tab ?? 0)?.blocks ?? []).flatMap(block => block.lines.map(line => line.text));

test('what is run again takes its tab again, and what else is run has a tab beside it', () => {
  const build = begin(item, 'build', 'Build');
  told(says('1', 'build', ['first']));
  begin(item, 'test', 'Tests');
  assert.deepEqual(titles(), [['Atlas.Grid: Build', 'Atlas.Grid: Tests']]);
  assert.deepEqual(windows, ['console', 'console']);
  assert.equal(begin(item, 'build', 'Build'), build);
  told(says('2', 'build', ['second']));
  assert.deepEqual(linesOf(build), ['second'], 'what the build before wrote is gone');
});
test('a pinned tab keeps what it shows', () => {
  const first = begin(item, 'build', 'Build');
  told(says('1', 'build', ['first'], { state: 'ended', code: 0 }));
  pin(first ?? 0);
  const second = begin(item, 'build', 'Build');
  told(says('2', 'build', ['second']));
  assert.notEqual(second, first);
  assert.deepEqual([linesOf(first), linesOf(second)], [['first'], ['second']]);
});
test('two outputs stand side by side, and are joined again', () => {
  const build = begin(item, 'build', 'Build') ?? 0;
  assert.ok(!splits(build), 'a tab alone has nothing to stand beside');
  const run = begin(item, 'run', 'Run') ?? 0;
  split(run);
  assert.deepEqual(
    shown().panes.map(pane => pane.on),
    [build, run],
  );
  unsplit(run);
  assert.deepEqual(
    shown().panes.map(pane => [...pane.tabs]),
    [[build, run]],
  );
  split(run);
  close([run]);
  assert.equal(shown().panes.length, 1, 'a pane without tabs is gone');
});
test('what the agent runs has a tab, and leaves the one that shows', () => {
  const build = begin(item, 'build', 'Build');
  windows = [];
  told(says('9', 'test', ['a test']));
  assert.deepEqual(titles(), [['Atlas.Grid: Build', 'Atlas.Grid: test']]);
  assert.deepEqual([shown().panes[0]?.on, windows], [build, []]);
});
test('lines are written once, also where they are told twice', () => {
  told(says('1', 'build', ['a', 'b']));
  told(says('1', 'build', ['b', 'c'], {}, 1));
  const [tab] = [...shown().outputs.keys()];
  assert.deepEqual(linesOf(tab), ['a', 'b', 'c']);
});
test('the last lines are kept', () => {
  const tab = begin(item, 'run', 'Run');
  for (let at = 0; at < 30; at++) {
    write(tab, Array.from({ length: 200 }, (_, line) => String(at * 200 + line)).join('\n'));
  }
  const lines = linesOf(tab);
  assert.ok(lines.length >= KEPT_LINES && lines.length < KEPT_LINES + 200, String(lines.length));
  assert.equal(lines.at(-1), '5999');
});
test('a refusal is written once: by the service that began, or by the page where it did not', () => {
  const tab = begin(item, 'build', 'Build');
  answered(tab, 'dotnet cannot be found', 'refused');
  assert.deepEqual([linesOf(tab), shown().outputs.get(tab ?? 0)?.state], [['dotnet cannot be found'], 'refused']);
  begin(item, 'build', 'Build');
  told(says('1', 'build', ['dotnet cannot be found'], { state: 'refused' }));
  answered(tab, 'dotnet cannot be found', 'refused');
  assert.deepEqual(linesOf(tab), ['dotnet cannot be found']);
});
test('a run whose tab was closed while it runs on does not come back', () => {
  const tab = begin(item, 'run', 'Run');
  told(says('1', 'run', ['a']));
  leave(tab ?? 0);
  told(says('1', 'run', ['b'], {}, 1));
  assert.equal(shown().outputs.size, 0);
  end(tab, 'ended');
});

/* The parts of the page follow the tools that are on (Peter, 2026-12-23): the Git and Commit tool windows while the
   tool that serves git is on, the Debug tool window while a tool that debugs a program is, and the Console
   while one that builds, tests or runs something is. */
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import './no-page';
import { gitPart, kindsAre, pageParts, partWith } from '../../src/core/client/common/ide/given-parts';
import { says, type Portal } from '../../src/core/client/common/ide/portal';
import { switchToolsOff } from '../../src/core/loader/client/shown';
import type { PagePart } from '../../src/core/client/common/tool/kit';
import type { KindInfo } from '../../src/core/client/common/ide/types';
import { part as console } from '../../src/tools/ide/ide-console/0.0.1/client/part';
import { part as debug } from '../../src/tools/ide/ide-debug/0.0.1/client/part';

const kind = (name: string, debugs?: readonly string[]): KindInfo =>
  ({ name, label: name, ...(debugs ? { debugs } : {}) }) as unknown as KindInfo;
const windows = (): string[] => pageParts().flatMap(one => (one.drawn ?? []).map(drawn => drawn.window));
const draws = (window: string): Pick<PagePart, 'drawn'> =>
  ({ drawn: [{ window, stores: [], draw: () => undefined }] }) as unknown as PagePart;

afterEach(() => {
  switchToolsOff(new Set());
  kindsAre(() => []);
});

test('git has its tool windows and commands only while the tool that serves it is there and on', () => {
  const git = { uses: 'git', git: {}, ...draws('git') } as unknown as PagePart;
  const commit = { uses: 'git', commit: {}, ...draws('commit') } as unknown as PagePart;
  says({ parts: [git, commit] } as unknown as Portal);
  assert.deepEqual(windows(), [], 'without a tool that serves git');
  says({ parts: [git, commit, { serves: 'git', tool: 'git-storage' }] } as unknown as Portal);
  assert.deepEqual(windows(), ['git', 'commit']);
  assert.ok(gitPart());
  switchToolsOff(new Set(['git-storage']));
  assert.deepEqual(windows(), [], 'while it is off');
  assert.equal(gitPart(), undefined);
  switchToolsOff(new Set());
  assert.deepEqual(windows(), ['git', 'commit'], 'once it is on again');
});

test('the Debug tool window is there only while the tool of a kind that debugs is on', () => {
  says({ parts: [debug] } as unknown as Portal);
  assert.deepEqual(windows(), [], 'before the kinds are known');
  let kinds = [kind('mindmap')];
  kindsAre(() => kinds);
  assert.deepEqual(windows(), [], 'where none debugs');
  kinds = [kind('mindmap'), kind('netproj', ['.cs'])];
  assert.deepEqual(windows(), ['debug']);
});

test('the Console tool window is there only while a tool whose output it shows is on', () => {
  says({ parts: [console] } as unknown as Portal);
  let kinds = [kind('mindmap')];
  kindsAre(() => kinds);
  assert.deepEqual(windows(), [], 'where none writes');
  kinds = [kind('mindmap'), { ...kind('netproj'), outputs: true }];
  assert.deepEqual(windows(), ['console']);
});

test('looking a part up for an item goes through the kinds only where the part is for some', () => {
  let asked = 0;
  kindsAre(() => {
    asked++;
    return [kind('netproj', ['.cs'])];
  });
  const git = { uses: 'git', git: {} } as unknown as PagePart;
  const commit = { uses: 'git', commit: {} } as unknown as PagePart;
  says({ parts: [debug, { serves: 'git' }, git, commit, { sharing: {} }] } as unknown as Portal);
  assert.ok(partWith(one => one.sharing));
  assert.ok(gitPart());
  assert.equal(asked, 0, 'a project of ten thousand items asks this for each of them');
  assert.equal(
    partWith(one => one.debug),
    debug,
  );
  assert.equal(asked, 1);
});

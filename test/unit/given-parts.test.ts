/* The parts of the page follow the tools that are on (Peter, 2026-12-23): the Git and Commit tool windows while the
   tool that serves git is on, and a part for the tools of some kinds while one of them is. The Debug tool window and
   the Console are tested in the tests of their tools. */
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import './no-page';
import { gitPart, kindsAre, pageParts, partWith } from '../../src/core/client/portal/ide/window/given-parts';
import { says, type Portal } from '../../src/core/client/portal/ide/window/portal';
import { switchToolsOff } from '../../src/core/loader/client/shown';
import type { PagePart } from '../../src/core/client/portal/tool/kit';
import type { KindInfo } from '../../src/core/client/portal/ide/types';
import { standIn } from '../support/stand-in';

const kind = (name: string, debugs?: readonly string[]): KindInfo =>
  standIn<KindInfo>({ name, label: name, ...(debugs ? { debugs } : {}) });
const windows = (): string[] => pageParts().flatMap(one => (one.drawn ?? []).map(drawn => drawn.window));
const draws = (window: string): Pick<PagePart, 'drawn'> =>
  standIn<PagePart>({ drawn: [{ window, stores: [], draw: () => undefined }] });
/* a part that is for the kinds whose tools debug, as the Debug tool window is */
const debug = standIn<PagePart>({ forKinds: (one: KindInfo) => !!one.debugs?.length, debug: {}, ...draws('debug') });

afterEach(() => {
  switchToolsOff(new Set());
  kindsAre(() => []);
});

test('git has its tool windows and commands only while the tool that serves it is there and on', () => {
  const git = standIn<PagePart>({ uses: 'git', git: {}, ...draws('git') });
  const commit = standIn<PagePart>({ uses: 'git', commit: {}, ...draws('commit') });
  says(standIn<Portal>({ parts: [git, commit] }));
  assert.deepEqual(windows(), [], 'without a tool that serves git');
  says(standIn<Portal>({ parts: [git, commit, { serves: 'git', tool: 'git-storage' }] }));
  assert.deepEqual(windows(), ['git', 'commit']);
  assert.ok(gitPart());
  switchToolsOff(new Set(['git-storage']));
  assert.deepEqual(windows(), [], 'while it is off');
  assert.equal(gitPart(), undefined);
  switchToolsOff(new Set());
  assert.deepEqual(windows(), ['git', 'commit'], 'once it is on again');
});

test('a part for the tools of some kinds is there only while one of them is', () => {
  says(standIn<Portal>({ parts: [debug] }));
  assert.deepEqual(windows(), [], 'before the kinds are known');
  kindsAre(() => [kind('knowledge-mind-map')]);
  assert.deepEqual(windows(), [], 'where none is of its kinds');
  kindsAre(() => [kind('knowledge-mind-map'), kind('code-dotnet-project', ['.cs'])]);
  assert.deepEqual(windows(), ['debug']);
});

test('looking a part up for an item goes through the kinds only where the part is for some', () => {
  let asked = 0;
  kindsAre(() => {
    asked++;
    return [kind('code-dotnet-project', ['.cs'])];
  });
  const git = standIn<PagePart>({ uses: 'git', git: {} });
  const commit = standIn<PagePart>({ uses: 'git', commit: {} });
  says(standIn<Portal>({ parts: [debug, { serves: 'git' }, git, commit, { sharing: {} }] }));
  assert.ok(partWith(one => one.sharing));
  assert.ok(gitPart());
  assert.equal(asked, 0, 'a project of ten thousand items asks this for each of them');
  assert.equal(
    partWith(one => one.debug),
    debug,
  );
  assert.equal(asked, 1);
});

/* When the page shows the Console tool window (Peter, 2026-12-23): while a tool of a kind that builds, tests or runs something is on. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import '../../../../../../test/support/no-page';
import { kindsAre, pageParts } from '../../../../../core/client/portal/ide/window/given-parts';
import { says, type Portal } from '../../../../../core/client/portal/ide/window/portal';
import type { KindInfo } from '../../../../../core/client/portal/ide/types';
import { part } from '../client/part';
import { standIn } from '../../../../../../test/support/stand-in';

const kind = (more: Partial<KindInfo> = {}): KindInfo => standIn<KindInfo>({ name: 'kind', label: 'kind', ...more });
const windows = (): string[] => pageParts().flatMap(one => (one.drawn ?? []).map(drawn => drawn.window));

test('the Console tool window is there only while a tool whose output it shows is on', () => {
  says(standIn<Portal>({ parts: [part] }));
  assert.deepEqual(windows(), [], 'before the kinds are known');
  kindsAre(() => [kind()]);
  assert.deepEqual(windows(), [], 'where none writes');
  kindsAre(() => [kind(), kind({ outputs: true })]);
  assert.deepEqual(windows(), ['console']);
});

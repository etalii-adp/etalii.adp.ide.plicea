/* What the Claude Project Viewer's page decides without drawing (etalii.adp spec 119, FR-017, FR-018, FR-025, FR-026,
   FR-038): where a link of a message leads, which threads a search and a state leave and in what order, which rows of a
   long list are drawn, and the context menu of a thread, none of whose entries ends in an ellipsis. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { leadsOf, pageOf } from '../client/links';
import { ROW, rowsDrawn, threadMenu, threadsShown } from '../client/rows';
import type { Thread } from '../format/read';
import { standIn } from '../../../../../../test/support/stand-in';
import { leading, nth } from '../../../../../core/platform/present';

const THREADS: Thread[] = [
  { id: 'a', title: 'Fix the checkout total', state: 'idle', updated: '2026-12-14T09:00:00Z' },
  {
    id: 'b',
    title: 'Add a basket test',
    state: 'running',
    updated: '2026-12-15T09:00:00Z',
    href: 'https://claude.ai/x',
  },
  { id: 'c', title: 'Old notes', state: 'ended' },
];

test('a link leads to the web, to a file of the project, to a thread, or nowhere', () => {
  assert.deepEqual(leadsOf('https://example.org/a', THREADS), { to: 'web', address: 'https://example.org/a' });
  assert.deepEqual(leadsOf('b', THREADS), { to: 'thread', thread: 'b' });
  assert.deepEqual(leadsOf('./src/checkout.ts:12', THREADS), { to: 'file', path: 'src/checkout.ts' });
  assert.deepEqual(leadsOf('javascript:alert(1)', THREADS), { to: 'nowhere' });
  assert.deepEqual(leadsOf('#top', THREADS), { to: 'nowhere' });
});

test('the page of a thread is opened where it is https, and no other address its source names', () => {
  assert.equal(pageOf({ href: 'https://claude.ai/chat/a' }), 'https://claude.ai/chat/a');
  for (const href of [
    undefined,
    '',
    'http://claude.ai/chat/a',
    'javascript:alert(1)',
    ' https://claude.ai',
    '//x.org',
  ]) {
    assert.equal(pageOf(href === undefined ? {} : { href }), undefined, href);
  }
});

test('a search and a state narrow the threads, newest first', () => {
  assert.deepEqual(
    threadsShown(THREADS, '', '').map(one => one.id),
    ['b', 'a', 'c'],
  );
  assert.deepEqual(
    threadsShown(THREADS, 'BASKET', '').map(one => one.id),
    ['b'],
  );
  assert.deepEqual(
    threadsShown(THREADS, '', 'idle').map(one => one.id),
    ['a'],
  );
});

test('only the rows in sight, and a few either side, are drawn', () => {
  assert.deepEqual(rowsDrawn(500, 0, ROW * 10), { first: 0, last: 18 });
  const far = rowsDrawn(500, ROW * 300, ROW * 10);
  assert.ok(far.first > 280 && far.last < 320);
  assert.deepEqual(rowsDrawn(3, 0, 600), { first: 0, last: 3 });
});

test('a thread opens in Claude only where its source has a page of it, and no entry ends in an ellipsis', () => {
  const host = standIn<Parameters<typeof threadMenu>[0]>();
  const item = standIn<Parameters<typeof threadMenu>[1]>();
  const reading = standIn<Parameters<typeof threadMenu>[2]>();
  const [open] = leading(
    threadMenu(host, item, reading, nth(THREADS, 0)) as Array<{ label: string; disabled?: unknown }>,
    1,
  );
  assert.equal(typeof open.disabled, 'string');
  const [linked] = leading(
    threadMenu(host, item, reading, nth(THREADS, 1)) as Array<{ label: string; disabled?: unknown }>,
    1,
  );
  assert.equal(linked.disabled, false);
  for (const entry of threadMenu(host, item, reading, nth(THREADS, 1))) {
    if (entry && typeof entry === 'object' && 'label' in entry) {
      assert.doesNotMatch(entry.label, /(\.\.\.|…)$/);
    }
  }
});

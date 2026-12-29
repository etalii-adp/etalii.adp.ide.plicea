/* Where a linked item lives besides its own document (client/elsewhere.ts), as Link of its context menu lists it: the
   other documents that hold its id, and none for an item that has no id or that no other document holds. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { LinkableDocument } from '../../../../../core/client/portal/tool/kit';
import { elsewhere, LISTED, pathOf, whyNotWith } from '../client/elsewhere';
import { nth, present } from '../../../../../core/platform/present';
import { standIn } from '../../../../../../test/support/stand-in';

const document = (itemId: string, path: string[], items: Array<{ key: string; id?: string; name: string }>) =>
  standIn<LinkableDocument>({
    itemId,
    name: `Document ${itemId}`,
    kind: 'knowledge-mind-map',
    path,
    items: items.map(one => ({ ...one, path: [], uses: 1 })),
  });

const DOCUMENTS = [
  document(
    'a',
    ['Shop', 'Ideas'],
    [
      { key: 'k1', id: 'k1', name: 'Payments' },
      { key: '@r.0', name: 'Loose' },
    ],
  ),
  document('b', ['Shop'], [{ key: 'k1', id: 'k1', name: 'Payments' }]),
  document('c', [], [{ key: 'x', id: 'x', name: 'Other' }]),
  document('d', ['Shop', 'Plans', 'Q3'], [{ key: 'k1', id: 'k1', name: 'Pay' }]),
];

test('a linked item is in the other documents that hold its id, in the order of the project', () => {
  const found = elsewhere(DOCUMENTS, 'a', 'k1');
  assert.equal(found.item?.name, 'Payments');
  assert.deepEqual(
    found.documents.map(one => [one.itemId, pathOf(one)]),
    [
      ['b', 'Shop'],
      ['d', 'Shop › Plans › Q3'],
    ],
  );
});

test('an item without an id, one no other document holds, and one that is not there are in no other document', () => {
  assert.deepEqual(elsewhere(DOCUMENTS, 'a', '@r.0').documents, []);
  assert.deepEqual(elsewhere(DOCUMENTS, 'c', 'x').documents, []);
  assert.deepEqual(elsewhere(DOCUMENTS, 'a', 'none').documents, []);
  assert.deepEqual(elsewhere(DOCUMENTS, 'gone', 'k1').documents, []);
  assert.equal(pathOf(nth(DOCUMENTS, 2)), '');
  assert.equal(LISTED, 7);
});

test('an item is linked with one item of each other document at most, and two documents never', () => {
  const a = document(
    'a',
    [],
    [
      { key: '@', id: 'a', name: 'A' },
      { key: 'x', id: 'x', name: 'X' },
    ],
  );
  const b = document(
    'b',
    [],
    [
      { key: '@', id: 'b', name: 'B' },
      { key: 'x', id: 'x', name: 'X' },
      { key: 'y', id: 'y', name: 'Y' },
    ],
  );
  const c = document(
    'c',
    [],
    [
      { key: '@', id: 'c', name: 'C' },
      { key: 'y', id: 'y', name: 'Y' },
      { key: 'z', name: 'Z' },
    ],
  );
  const all = [a, b, c];
  const of = (one: LinkableDocument, key: string) => ({
    itemId: one.itemId,
    item: present(
      one.items.find(item => item.key === key),
      'one.items.find(item => item.key === key)',
    ),
  });
  /* x is linked in a and b: another item of b cannot join it, nor y, whose links reach b */
  assert.equal(whyNotWith(all, of(a, 'x'), of(b, 'x')), 'Linked with it already');
  assert.equal(whyNotWith(all, of(a, 'x'), of(b, 'y')), 'Its document holds an item linked with it already.');
  assert.equal(whyNotWith(all, of(a, 'x'), of(c, 'y')), 'Its links reach Document b, where it has a link already.');
  assert.equal(whyNotWith(all, of(a, 'x'), of(c, 'z')), undefined);
  assert.equal(whyNotWith(all, of(a, 'x'), of(a, '@')), 'It is in the same document.');
  /* a document with an item, but never with another document */
  assert.equal(whyNotWith(all, of(c, 'z'), of(a, '@')), undefined);
  assert.equal(whyNotWith(all, of(a, '@'), of(c, '@')), 'Two documents cannot be linked with each other.');
});

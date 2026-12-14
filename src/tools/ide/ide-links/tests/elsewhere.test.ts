/* Where a linked item lives besides its own document (client/elsewhere.ts), as Link of its context menu lists it: the
   other documents that hold its id, and none for an item that has no id or that no other document holds. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { LinkableDocument } from '../../../../core/client/common/tool/kit';
import { elsewhere, LISTED, pathOf } from '../client/elsewhere';

const document = (itemId: string, path: string[], items: { key: string; id?: string; name: string }[]) =>
  ({
    itemId,
    name: `Document ${itemId}`,
    kind: 'mindmap',
    path,
    items: items.map(one => ({ ...one, path: [], uses: 1 })),
  }) as unknown as LinkableDocument;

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
  assert.equal(pathOf(DOCUMENTS[2]), '');
  assert.equal(LISTED, 7);
});

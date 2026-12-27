/* The elements of a timeline as Link lists and updates them (service/items/items.ts): by id or by place, and a new id
   carried to every connection that names the old one. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nth, present } from '../../../../../core/platform/present';
import { items } from '../service/items/items';
import type { TimelineDocument } from '../document';
import { standIn } from '../../../../../../test/support/stand-in';

const DOC = standIn<TimelineDocument>({
  elements: [
    { id: 'start', label: 'Start', date: '2026-01-01' },
    { label: 'Launch', date: '2026-06-01' },
  ],
  connections: [{ from: 'start', to: 'start' }],
});

test('a timeline lists its elements by id or by place', () => {
  assert.deepEqual(
    items.items(DOC).map(one => [one.key, one.name]),
    [
      ['start', 'Start'],
      ['@e.1', 'Launch'],
    ],
  );
});

test('an element that takes a new id takes it in its connections too', () => {
  const updated = present(items.update(DOC, { key: 'start', newId: 'begin', name: 'Begin' }), 'the updated document');
  assert.equal(nth(updated.elements, 0).id, 'begin');
  assert.equal(nth(updated.elements, 0).label, 'Begin');
  assert.deepEqual(updated.connections?.[0], { from: 'begin', to: 'begin' });
  const placed = present(items.update(DOC, { key: '@e.1', newId: 'launch' }), 'the updated document');
  assert.equal(nth(placed.elements, 1).id, 'launch');
  assert.equal(items.update(DOC, { key: '@e.0', name: 'X' }), undefined);
});

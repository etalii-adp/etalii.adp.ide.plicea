/* How a timeline is shared (service/collaborate/): each element and connection an object of its own with its id, and
   the timeline made of them again as it was. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { timelineDocOf, timelineSharedOf, TIMELINE_LINES } from '../service/collaborate/objects';
import type { TimelineDocument } from '../document';
import { nth } from '../../../../../core/platform/present';

const ordersOf = (ids: readonly string[], was: ReadonlyMap<string, number>): number[] =>
  ids.map((id, at) => was.get(id) ?? at);

test('a timeline is shared as its elements and connections, and made of them again as it was', () => {
  const doc: TimelineDocument = {
    timeline: 1,
    elements: [
      { id: 'a', label: 'A', begin: '2027-01-01', end: '2027-02-01', row: 0, link: 'item1' },
      { id: 'b', label: 'B', begin: '2027-03-01T10:00:00', row: -1 },
    ],
    connections: [{ id: 'c', from: 'a', to: 'b', label: 'leads' }],
  };
  const shared = timelineSharedOf(ordersOf, doc);
  assert.deepEqual(
    shared.objects.map(object => object.id),
    ['e.a', 'e.b', 'c.c'],
  );
  for (const object of shared.objects) {
    assert.deepEqual(TIMELINE_LINES.objectOf(TIMELINE_LINES.lineOf(object)), object);
  }
  assert.deepEqual(timelineDocOf(shared), doc);
  /* an element without an id gets one, and a line that is no part of a timeline is refused */
  const named = timelineSharedOf(ordersOf, { elements: [{ label: 'C', begin: '2027-01-01', row: 0 }] });
  assert.match(nth(named.objects, 0).id, /^e\.[0-9a-z]{25}$/);
  assert.equal(TIMELINE_LINES.objectOf('{"id":"e.a","t":"e","order":0,"label":"A","begin":"x","row":0.5}'), undefined);
});

/* A graph view as two people share it. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { present } from '../../../../../../core/platform/present';
import { sharedFormOf } from '../../../../../base/collaborate/0.0.1/service/public';
import type { GraphViewDocument } from '../../document';

const VIEW: GraphViewDocument = { query: 'MATCH (p:Person)', layout: 'rings', places: { a: { x: 40, y: 60 } } };

test('a view is shared by its query, its layout and each place, and comes back the same', () => {
  const form = present(sharedFormOf('data-graph-view'), 'data-graph-view');
  for (const doc of [VIEW, { query: 'MATCH (p)' }]) {
    assert.deepEqual(form.docOf(form.sharedOf(doc)), doc);
  }
  /* each place is an object of its own: two who move two nodes at once both keep what they moved */
  assert.equal(form.sharedOf(VIEW).objects.length, 3);
});

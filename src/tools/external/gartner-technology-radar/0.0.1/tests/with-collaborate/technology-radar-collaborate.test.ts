/* A technology radar as two people share it. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { present } from '../../../../../../core/platform/present';
import { sharedFormOf } from '../../../../../base/collaborate/0.0.1/service/public';
import type { HypeCycleDocument } from '../../document';
import { addTrend, removeTrend } from '../../format/operations';

test('a radar is shared trend by trend, and comes back the same', () => {
  const doc: HypeCycleDocument = { trends: [] };
  assert.equal(addTrend(doc, { name: 'Fusion', at: 5, plateau: 'over 10 years' }), 0);
  assert.equal(addTrend(doc, { name: 'Batteries', at: 20, plateau: '5 to 10 years', note: 'Solid state' }), 1);
  const form = present(sharedFormOf('gartner-technology-radar'), 'gartner-technology-radar');
  const shared = form.sharedOf(doc);
  assert.equal(shared.objects.length, 2);
  assert.deepEqual(form.docOf(shared), doc);
  removeTrend(doc, 0);
  assert.deepEqual(
    doc.trends.map(one => one.name),
    ['Batteries'],
  );
});

/* A technology radar: the phases along its curve, what is found wrong in its file, and how it is shared. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { present } from '../../../../../core/platform/present';
import { sharedFormOf } from '../../../../base/collaborate/0.0.1/service/public';
import type { HypeCycleDocument } from '../document';
import { addTrend, phaseOf, removeTrend } from '../format/operations';
import { checks } from '../service/checks/checks';

test('a place along the curve is in the phase that ends at it or after it', () => {
  assert.equal(phaseOf(0), 'Innovation trigger');
  assert.equal(phaseOf(12), 'Innovation trigger');
  assert.equal(phaseOf(12.5), 'Peak of inflated expectations');
  assert.equal(phaseOf(100), 'Plateau of productivity');
});

test('a trend past the end of the curve, one of no plateau there is and two of one name are found', async () => {
  const trend = { name: 'Fusion', at: 5, plateau: 'over 10 years' };
  assert.deepEqual(await checks({ text: '', document: { trends: [trend] } }), []);
  assert.deepEqual(await checks({ text: '', document: { trends: [{ ...trend, at: 101 }] } }), [
    'trends[0].at is not a number from 0 to 100',
  ]);
  assert.equal((await checks({ text: '', document: { trends: [{ ...trend, plateau: 'soon' }] } })).length, 1);
  assert.equal((await checks({ text: '', document: { trends: [trend, trend] } })).length, 1);
});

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

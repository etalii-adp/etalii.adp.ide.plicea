/* An SDG evaluation as a collaboration shares it (service/collaborate/objects.ts): each passage, verdict, target and
   tension an object of its own, so two people who change different ones both keep their change; and what of it other
   documents link with (service/items/items.ts). */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { SdgDocument } from '../document';
import { newEmptyFile } from '../disk/starter';
import { elementsOf, partOf, removeElements, setNoConnection, setTension, setVerdict } from '../format/operations';
import { SDG_LINES, isSdgDocument, sdgDocOf, sdgNeedsIds, sdgSharedOf } from '../service/collaborate/objects';
import { items } from '../service/items/items';
import { nth } from '../../../../../core/platform/present';

const P1 = '0000000000000000000000001';
const P2 = '0000000000000000000000002';
const filled = (): SdgDocument => {
  const doc: SdgDocument = {
    ...newEmptyFile(),
    document: 'plan.md',
    passages: [
      { id: P1, name: 'Half the food waste', quote: 'We halve food waste in our stores by 2028.' },
      { id: P2, name: 'Gas ovens', quote: 'We keep the gas ovens of our bakeries.', before: 'by 2029. ' },
    ],
  };
  setVerdict(doc, P1, '12.3', 'for', { by: 'Ann' }, { reason: 'It halves waste.', substance: 'fully' });
  setVerdict(doc, P2, '7.2', 'against', { by: 'Agent', proposed: true }, { reason: 'It keeps gas.' });
  setNoConnection(doc, ['14.1'], { by: 'Ann' });
  setTension(doc, ['12.3', '7.2'], { by: 'Ann' }, { score: -1, reason: 'Cooling takes power.' });
  return doc;
};
const ordersOf = (ids: readonly string[]): number[] => ids.map((_, index) => index + 1);

test('an evaluation is shared as its parts and comes back as it was', () => {
  const doc = filled();
  assert.ok(isSdgDocument(doc));
  assert.equal(sdgNeedsIds(doc), false);
  const shared = sdgSharedOf(ordersOf, doc);
  assert.deepEqual(sdgDocOf(shared), doc);
  /* every part is a line of its own, read back as the object it was */
  assert.equal(shared.objects.length, 1 + 2 + 2 + 1 + 1);
  for (const object of shared.objects) {
    assert.deepEqual(SDG_LINES.objectOf(SDG_LINES.lineOf(object)), object);
  }
  assert.equal(isSdgDocument({ document: 'plan.md' }), false);
});

test('a passage that is removed takes its verdicts with it, and a tension goes with its target', () => {
  const doc = filled();
  assert.deepEqual(elementsOf(doc), [`p:${P1}`, `p:${P2}`]);
  assert.deepEqual(partOf(`p:${P1}`), { what: 'p', id: P1 });
  assert.equal(partOf('nothing'), undefined);
  removeElements(doc, [`p:${P2}`]);
  assert.deepEqual(
    doc.verdicts.map(verdict => verdict.passage),
    [P1],
  );
  /* nothing touches 7.2 any more, so the tension with it says nothing */
  assert.equal(doc.tensions.length, 0);
  removeElements(doc, ['t:14.1']);
  assert.equal(doc.noConnection.length, 0);
  const again = filled();
  removeElements(again, [`x:${nth(again.tensions, 0).id}`]);
  assert.deepEqual([again.tensions.length, again.verdicts.length], [0, 2]);
});

test('the passages are what other documents link with, each by its id and name', () => {
  const doc = filled();
  const listed = items.items(doc);
  assert.deepEqual(
    listed.filter(item => item.id === P1 || item.id === P2).map(item => item.name),
    ['Half the food waste', 'Gas ovens'],
  );
});

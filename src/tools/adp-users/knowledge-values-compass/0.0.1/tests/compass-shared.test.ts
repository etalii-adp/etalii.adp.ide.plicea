/* A values compass as a collaboration shares it (service/collaborate/objects.ts): each part an object of its own,
   written as a line that reads back as itself, and two people who answer two questions at once change two objects. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  compassDocOf,
  compassNeedsIds,
  compassOfLine,
  compassSharedOf,
  lineOfCompass,
} from '../service/collaborate/objects';
import { newExampleFile } from '../disk/starter';
import { weigh } from '../format/operations';
import { nth } from '../../../../../core/platform/present';

/* the order of a list, as collaborate numbers it: what kept its id keeps its number, and what is new goes after */
const ordersOf = (ids: readonly string[], was: ReadonlyMap<string, number>): number[] => {
  let next = Math.max(0, ...was.values());
  return ids.map(id => was.get(id) ?? ++next);
};

test('a compass is shared as its objects, each a line that reads back as itself, and made again of them', () => {
  const doc = newExampleFile();
  const shared = compassSharedOf(ordersOf, doc);
  for (const object of shared.objects) {
    assert.deepEqual(compassOfLine(lineOfCompass(object)), object);
  }
  assert.deepEqual(compassDocOf(shared), doc);
  const before = new Set(shared.objects.map(lineOfCompass));
  weigh(doc, nth(doc.values, 0).id, nth(doc.values, 2).id, 'more');
  const after = compassSharedOf(ordersOf, doc, shared).objects.map(lineOfCompass);
  assert.equal(after.filter(line => !before.has(line)).length, 1, 'an answer adds one object');
});

test('a line that is no object of the compass is refused', () => {
  const { objects } = compassSharedOf(ordersOf, newExampleFile());
  const line = (t: string): string => {
    const found = objects.find(object => object.t === t);
    assert.ok(found);
    return lineOfCompass(found);
  };
  for (const wrong of [
    line('d').replace(/"reflect":\d+/, '"reflect":0'),
    line('d').replace('"choice"', '"guess"'),
    line('v').replace('"name"', '"colour"'),
    line('v').replace('"t":"v"', '"t":"c"'),
    line('c').replace('"more"', '"most"'),
    line('c').replace(/"order":\d+/, '"order":"1"'),
    'not json',
  ]) {
    assert.equal(compassOfLine(wrong), undefined, wrong);
  }
});

test('a compass whose ids cannot be shared is given ids before, and its comparisons keep what they name', () => {
  const doc = newExampleFile();
  assert.ok(!compassNeedsIds(doc));
  const old = nth(doc.values, 0).id;
  nth(doc.values, 0).id = 'no id';
  for (const one of doc.comparisons) {
    one.to = one.to === old ? 'no id' : one.to;
  }
  assert.ok(compassNeedsIds(doc));
  const again = compassDocOf(compassSharedOf(ordersOf, doc));
  assert.equal(nth(again.comparisons, 0).to, nth(again.values, 0).id);
});

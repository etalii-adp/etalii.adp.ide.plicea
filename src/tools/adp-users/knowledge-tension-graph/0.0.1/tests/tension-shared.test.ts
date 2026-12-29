/* A tension graph as a collaboration shares it (service/collaborate/objects.ts): each part an object of its own, written
   as a line that reads back as itself, and two people who set two values at once change two objects. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  lineOfTension,
  tensionDocOf,
  tensionNeedsIds,
  tensionOfLine,
  tensionSharedOf,
} from '../service/collaborate/objects';
import { newExampleFile } from '../disk/starter';
import { decide, keepAttempt } from '../format/operations';
import { nth } from '../../../../../core/platform/present';

/* the order of a list, as collaborate numbers it: what kept its id keeps its number, and what is new goes after */
const ordersOf = (ids: readonly string[], was: ReadonlyMap<string, number>): number[] => {
  let next = Math.max(0, ...was.values());
  return ids.map(id => was.get(id) ?? ++next);
};

test('a graph is shared as its objects, each a line that reads back as itself, and made again of them', () => {
  const doc = newExampleFile();
  keepAttempt(doc);
  const shared = tensionSharedOf(ordersOf, doc);
  for (const object of shared.objects) {
    assert.deepEqual(tensionOfLine(lineOfTension(object)), object);
  }
  assert.deepEqual(tensionDocOf(shared), doc);
  const before = new Set(shared.objects.map(lineOfTension));
  decide(doc, 1, 77);
  const after = tensionSharedOf(ordersOf, doc, shared).objects.map(lineOfTension);
  assert.equal(after.filter(line => !before.has(line)).length, 1, 'a value that is set changes one object');
});

test('a line that is no object of the graph is refused', () => {
  const shared = tensionSharedOf(ordersOf, newExampleFile());
  const line = lineOfTension(nth(shared.objects, 0));
  assert.ok(tensionOfLine(line));
  for (const wrong of [
    line.replace(/"at":\d+/, '"at":140'),
    line.replace('"name"', '"colour"'),
    line.replace('"t":"v"', '"t":"p"'),
    line.replace(/"order":\d+/, '"order":"1"'),
    'not json',
  ]) {
    assert.equal(tensionOfLine(wrong), undefined, wrong);
  }
});

test('a graph whose ids are held twice is given ids before it is shared, and its wishes keep what they name', () => {
  const doc = newExampleFile();
  const old = nth(doc.values, 0).id;
  nth(doc.values, 0).id = 'no id';
  for (const wish of doc.wishes) {
    wish.value = wish.value === old ? 'no id' : wish.value;
  }
  assert.ok(tensionNeedsIds(doc));
  const again = tensionDocOf(tensionSharedOf(ordersOf, doc));
  assert.equal(nth(again.wishes, 0).value, nth(again.values, 0).id);
  assert.ok(!tensionNeedsIds(newExampleFile()));
});

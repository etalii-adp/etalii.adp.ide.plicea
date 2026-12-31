/* A path dependency graph as a collaboration shares it (service/collaborate/objects.ts): each part an object of its
   own, written as a line that reads back as itself. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  lineOfPath,
  pathDocOf,
  pathNeedsIds,
  pathOfLine,
  pathSharedOf,
  type PathObject,
} from '../service/collaborate/objects';
import { newExampleFile } from '../disk/starter';
import { moveBy, setText } from '../format/operations';
import { nth } from '../../../../../core/platform/present';

/* the order of a list, as collaborate numbers it: what kept its id keeps its number, and what is new goes after */
const ordersOf = (ids: readonly string[], was: ReadonlyMap<string, number>): number[] => {
  let next = Math.max(0, ...was.values());
  return ids.map(id => was.get(id) ?? ++next);
};

test('a graph is shared as its objects, each a line that reads back as itself, and made again of them', () => {
  const doc = newExampleFile();
  setText(doc, 's.0', 'icon', 'flag');
  const shared = pathSharedOf(ordersOf, doc);
  for (const object of shared.objects) {
    assert.deepEqual(pathOfLine(lineOfPath(object)), object);
  }
  assert.deepEqual(pathDocOf(shared), doc);
  const before = new Set(shared.objects.map(lineOfPath));
  moveBy(doc, 's.1', 10, 0);
  const after = pathSharedOf(ordersOf, doc, shared).objects.map(lineOfPath);
  assert.equal(after.filter(line => !before.has(line)).length, 1, 'a step that is moved changes one object');
});

test('a line that is no object of the graph is refused', () => {
  const { objects } = pathSharedOf(ordersOf, newExampleFile());
  const line = (t: PathObject['t']): string => {
    const found = objects.find(object => object.t === t);
    assert.ok(found);
    return lineOfPath(found);
  };
  for (const wrong of [
    line('s').replace('"name"', '"colour"'),
    line('s').replace(/"x":-?\d+/, '"x":"0"'),
    line('w').replace('"taken"', '"won"'),
    line('w').replace(/"pull":\d+/, '"pull":101'),
    line('g').replace(/"strength":\d+/, '"strength":-1'),
    line('g').replace('"t":"g"', '"t":"s"'),
    'not json',
  ]) {
    assert.equal(pathOfLine(wrong), undefined, wrong);
  }
});

test('a graph whose ids cannot be shared is given ids before, and what named a step names it still', () => {
  const doc = newExampleFile();
  assert.ok(!pathNeedsIds(doc));
  const old = nth(doc.steps, 0).id;
  nth(doc.steps, 0).id = 'no id';
  for (const way of doc.ways) {
    way.from = way.from === old ? 'no id' : way.from;
  }
  assert.ok(pathNeedsIds(doc));
  const again = pathDocOf(pathSharedOf(ordersOf, doc));
  assert.equal(nth(again.ways, 0).from, nth(again.steps, 0).id);
});

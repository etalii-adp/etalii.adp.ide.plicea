/* A cascading dependency graph as a collaboration shares it (service/collaborate/objects.ts): each element and
   dependency an object of its own, written as a line and read back as itself, a graph made of its objects in the
   order of their places, ids given where they are missing or held twice, and a line that is no object refused. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  cascadingDocOf,
  cascadingNeedsIds,
  cascadingOfLine,
  cascadingSharedOf,
  lineOfCascading,
} from '../service/collaborate/objects';
import { newExampleFile } from '../disk/starter';
import type { CascadingDocument } from '../document';
import { followElements } from '../client/follow';
import { rename } from '../client/operations';

/* the order of a list, as collaborate numbers it: what kept its id keeps its number, and what is new goes after */
const ordersOf = (ids: readonly string[], was: ReadonlyMap<string, number>): number[] => {
  let next = Math.max(0, ...was.values());
  return ids.map(id => was.get(id) ?? ++next);
};

test('a graph is shared as its objects, each a line that reads back as itself, and made again of them', () => {
  const doc = newExampleFile();
  const shared = cascadingSharedOf(ordersOf, doc);
  assert.equal(shared.objects.length, doc.elements.length + doc.dependencies.length);
  for (const object of shared.objects) {
    assert.deepEqual(cascadingOfLine(lineOfCascading(object)), object);
  }
  assert.deepEqual(cascadingDocOf(shared), doc);
  const again = cascadingSharedOf(ordersOf, doc, shared);
  assert.deepEqual(again, shared, 'what did not change keeps its numbers');
});

test('a line that is no object of the graph is refused', () => {
  const line = lineOfCascading({ id: 'e.a', t: 'e', order: 1, name: 'A', x: 0, y: 0, knockout: 25 });
  assert.ok(cascadingOfLine(line));
  for (const wrong of [
    line.replace('"knockout":25', '"knockout":175'),
    line.replace('"knockout":25', '"knockout":25,"warning":2.5'),
    line.replace('"knockout":25', '"knockout":25,"critical":false'),
    line.replace('"e.a"', '"x.a"'),
    line.replace('"name":"A"', '"name":3'),
    line.replace('"order":1', '"order":1,"state":"red"'),
    'not json',
  ]) {
    assert.equal(cascadingOfLine(wrong), undefined, wrong);
  }
});

test('a graph whose ids are held twice is given ids before it is shared', () => {
  const doc: CascadingDocument = {
    elements: [
      { id: 'a', name: 'A', x: 0, y: 0, knockout: 25 },
      { id: 'a', name: 'B', x: 0, y: 0, knockout: 25 },
    ],
    dependencies: [{ id: 'a', from: 'a', to: 'a' }],
  };
  assert.ok(cascadingNeedsIds(doc));
  const shared = cascadingDocOf(cascadingSharedOf(ordersOf, doc));
  assert.equal(new Set([...shared.elements, ...shared.dependencies].map(one => one.id)).size, 3);
  assert.ok(!cascadingNeedsIds(newExampleFile()));
});

const named = (...names: string[]): CascadingDocument => ({
  elements: names.map(name => ({ id: `id-${name}`, name, x: 0, y: 0, knockout: 25 })),
  dependencies: [],
});

test('an element that is being named is followed by its id when somebody else adds one or takes one away', () => {
  const doc = named('A', 'New element');
  const after = named('New one', 'A', 'New element');
  const moves = followElements(doc, after);
  assert.equal(moves.still, false);
  assert.equal(moves.at('e.1'), 'e.2');
  rename(after, Number(moves.at('e.1')?.slice(2)), 'Mine');
  assert.deepEqual(
    after.elements.map(one => one.name),
    ['New one', 'A', 'Mine'],
  );
  assert.equal(followElements(doc, named('A')).at('e.1'), undefined);
});

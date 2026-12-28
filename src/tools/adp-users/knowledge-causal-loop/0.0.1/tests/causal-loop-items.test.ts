/* The variables and loops of a causal loop diagram as Link lists and updates them (service/items/items.ts): by id or by
   place, and a new id carried to every place the diagram names the old one. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nth, present } from '../../../../../core/platform/present';
import { items } from '../service/items/items';
import type { CausalLoopDocument } from '../document';
import { standIn } from '../../../../../../test/support/stand-in';

const DOC = standIn<CausalLoopDocument>({
  variables: [
    { id: 'demand', name: 'Demand', x: 0, y: 0 },
    { name: 'Revenue', x: 300, y: 0 },
  ],
  links: [{ from: 0, to: 1, sign: '+' }],
  loops: [{ id: 'growth', name: 'Growth', kind: 'R', members: ['demand'] }, { name: 'Unnamed' }],
  scenarios: [
    {
      name: 'More',
      values: [{ variable: 'demand', value: 2 }],
      loops: [{ id: 'growth', name: 'Growth', members: ['demand'] }],
    },
  ],
});

test('a causal loop diagram lists its variables and loops by id or by place', () => {
  assert.deepEqual(
    items.items(DOC).map(one => [one.key, one.name, one.what]),
    [
      ['demand', 'Demand', 'Variable'],
      ['@v.1', 'Revenue', 'Variable'],
      ['growth', 'Growth', 'Loop'],
      ['@o.1', 'Unnamed', 'Loop'],
    ],
  );
});

test('a variable that takes a new id takes it in loops and scenarios too, and leaves the document it was given', () => {
  const updated = present(items.update(DOC, { key: 'demand', newId: 'd2', name: 'Need' }), 'the updated document');
  assert.equal(nth(updated.variables, 0).id, 'd2');
  assert.equal(nth(updated.variables, 0).name, 'Need');
  assert.deepEqual(nth(updated.loops, 0).members, ['d2']);
  assert.equal(updated.scenarios?.[0]?.values?.[0]?.variable, 'd2');
  assert.deepEqual(updated.scenarios[0].loops?.[0]?.members, ['d2']);
  assert.equal(nth(DOC.variables, 0).id, 'demand');
});

test('an item without an id is found by its place, and a loop id renames the scenarios that name it', () => {
  const placed = present(items.update(DOC, { key: '@v.1', newId: 'rev' }), 'the updated document');
  assert.equal(nth(placed.variables, 1).id, 'rev');
  const loop = present(items.update(DOC, { key: 'growth', newId: 'g2' }), 'the updated document');
  assert.equal(nth(loop.loops, 0).id, 'g2');
  assert.equal(loop.scenarios?.[0]?.loops?.[0]?.id, 'g2');
  assert.equal(items.update(DOC, { key: 'nothing', name: 'X' }), undefined);
  assert.equal(items.update(DOC, { key: '@v.0', name: 'X' }), undefined, 'a place of an item that has an id');
});

test('a causal loop diagram accepts only ids its collaboration reads', () => {
  assert.ok(items.accepts('a1b2c3d4e5'));
  assert.ok(!items.accepts('has space'));
});

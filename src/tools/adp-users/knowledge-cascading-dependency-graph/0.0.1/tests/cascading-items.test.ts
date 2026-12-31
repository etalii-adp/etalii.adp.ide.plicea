/* The elements of a cascading dependency graph as Link lists and updates them (service/items/items.ts): read from the
   file and written back, and a new id carried to every dependency that names the old one. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { items } from '../service/items/items';
import { nth } from '../../../../../core/platform/present';

const FILE =
  'id: 5v0e2a6k1m9q3s7u4w8y0b2d4\nname: "Power grid"\nkind: adp/knowledge-cascading-dependency-graph@0.0.1\n' +
  [
    'elements:',
    '  - { id: power, name: "Power supply", x: 0, y: 0, knockout: 75, critical: true }',
    '  - { id: dc, name: "Data center", x: 260, y: 100, knockout: 50 }',
    'dependencies:',
    '  - { id: d1, from: power, to: dc }',
  ].join('\n') +
  '\n';

test('a cascading dependency graph lists its elements by id', () => {
  assert.deepEqual(
    items.items(items.read(FILE)).map(one => [one.key, one.id, one.name]),
    [
      ['power', 'power', 'Power supply'],
      ['dc', 'dc', 'Data center'],
    ],
  );
});

test('an element that takes a new id takes it in its dependencies too, and is written to the file', () => {
  const doc = items.read(FILE);
  const updated = items.update(doc, { key: 'power', newId: 'k3m9x0a2b1', name: 'Grid power' });
  assert.ok(updated);
  assert.deepEqual(updated.graph.dependencies[0], { id: 'd1', from: 'k3m9x0a2b1', to: 'dc' });
  assert.equal(nth(doc.graph.dependencies, 0).from, 'power');
  const again = items.items(items.read(items.write(updated)));
  assert.deepEqual(
    again.map(one => [one.key, one.name]),
    [
      ['k3m9x0a2b1', 'Grid power'],
      ['dc', 'Data center'],
    ],
  );
  assert.equal(items.update(doc, { key: 'none', name: 'X' }), undefined);
  assert.ok(items.accepts('k3m9x0a2b1'));
  assert.ok(!items.accepts('has space'));
});

/* The layers of a map view as Link lists and updates them (service/items/items.ts). */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { items } from '../service/items/items';
import type { MapDocument } from '../document';
import { present } from '../../../../../core/platform/present';

const DOC: MapDocument = {
  layers: [
    { id: 'roads', name: 'Roads', colour: 'blue' },
    { name: 'Substations', colour: 'green' },
  ],
};

test('a map lists its layers, and one takes an id and a name', () => {
  assert.deepEqual(
    items.items(DOC).map(one => [one.key, one.name, one.what]),
    [
      ['roads', 'Roads', 'Layer'],
      ['@l.1', 'Substations', 'Layer'],
    ],
  );
  const updated = present(
    items.update(DOC, { key: '@l.1', newId: 'a1b2c3d4e5', name: 'Stations' }),
    "items.update(DOC, { key: '@l.1', newId: 'a1b2c3d4e5', nam...",
  );
  assert.deepEqual(
    [present(updated.layers[1], 'updated.layers[1]').id, present(updated.layers[1], 'updated.layers[1]').name],
    ['a1b2c3d4e5', 'Stations'],
  );
  assert.equal(present(DOC.layers[1], 'DOC.layers[1]').id, undefined);
  assert.ok(!items.accepts('has space'));
});

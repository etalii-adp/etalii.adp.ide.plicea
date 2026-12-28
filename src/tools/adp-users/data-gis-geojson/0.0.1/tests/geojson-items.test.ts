/* The features of GeoJSON data as Link lists and updates them (service/items/items.ts): each by its id, named by its
   name, and written back to the file with a new id or name. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { items } from '../service/items/items';
import { nth } from '../../../../../core/platform/present';

const FILE = JSON.stringify({
  type: 'FeatureCollection',
  features: [
    { type: 'Feature', id: 'hq', geometry: { type: 'Point', coordinates: [4.9, 52.37] }, properties: { name: 'HQ' } },
    {
      type: 'Feature',
      id: 'route',
      geometry: {
        type: 'LineString',
        coordinates: [
          [4.9, 52.37],
          [5.1, 52.09],
        ],
      },
      properties: {},
    },
  ],
});

test('GeoJSON data lists its features by id, with their name and geometry', () => {
  assert.deepEqual(
    items.items(items.read(FILE)).map(one => [one.key, one.id, one.name, one.what]),
    [
      ['hq', 'hq', 'HQ', 'Point'],
      ['route', 'route', 'route', 'Line'],
    ],
  );
});

test('a feature takes a new id and name, written to the file, and the data before is left as it was', () => {
  const doc = items.read(FILE);
  const updated = items.update(doc, { key: 'route', newId: 'k3m9x0a2b1', name: 'Supply route' });
  assert.ok(updated);
  assert.equal(nth(doc.features, 1).id, 'route');
  assert.deepEqual(
    items.items(items.read(items.write(updated))).map(one => [one.key, one.name]),
    [
      ['hq', 'HQ'],
      ['k3m9x0a2b1', 'Supply route'],
    ],
  );
  assert.equal(items.update(doc, { key: 'none', name: 'X' }), undefined);
  assert.ok(items.accepts('k3m9x0a2b1'));
  assert.ok(!items.accepts('has space'));
});

/* The components of a Wardley map as Link lists and updates them (service/items/items.ts). */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { items } from '../service/items/items';
import type { WardleyDocument } from '../document';
import { present } from '../../../../../core/platform/present';

const DOC: WardleyDocument = {
  components: [
    { name: 'Customer', visibility: 1, evolution: 0.5, user: true },
    { id: 'power', name: 'Power', visibility: 0.1, evolution: 0.9 },
  ],
  needs: [[0, 1]],
};

test('a Wardley map lists its components, and one takes an id and a name', () => {
  assert.deepEqual(
    items.items(DOC).map(one => one.key),
    ['@c.0', 'power'],
  );
  const updated = present(
    items.update(DOC, { key: '@c.0', newId: 'cust', name: 'Client' }),
    "items.update(DOC, { key: '@c.0', newId: 'cust', name: 'Cl...",
  );
  assert.deepEqual(
    [
      present(updated.components[0], 'updated.components[0]').id,
      present(updated.components[0], 'updated.components[0]').name,
    ],
    ['cust', 'Client'],
  );
  assert.deepEqual(updated.needs, [[0, 1]]);
  assert.equal(items.update(DOC, { key: 'nothing', name: 'X' }), undefined);
  assert.ok(!items.accepts('two words'));
});

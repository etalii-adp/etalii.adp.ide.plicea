/* The nodes of a dependency graph as Link lists and updates them (service/items/items.ts): a new id carried to every
   dependency that names the old one. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nth, present } from '../../../../../core/platform/present';
import { items } from '../service/items/items';
import type { DependencyDocument } from '../document';
import { standIn } from '../../../../../../test/support/stand-in';

const DOC = standIn<DependencyDocument>({
  elements: [
    { id: 'api', label: 'API' },
    { id: 'db', label: 'Database' },
  ],
  relations: [{ from: 'api', to: 'db' }],
});

test('a dependency graph lists its nodes by id', () => {
  assert.deepEqual(
    items.items(DOC).map(one => [one.key, one.name]),
    [
      ['api', 'API'],
      ['db', 'Database'],
    ],
  );
});

test('a node that takes a new id takes it in its dependencies too', () => {
  const updated = present(items.update(DOC, { key: 'db', newId: 'store', name: 'Store' }), 'the updated document');
  assert.deepEqual(updated.elements[1], { id: 'store', label: 'Store' });
  assert.deepEqual(updated.relations[0], { from: 'api', to: 'store' });
  assert.equal(nth(DOC.relations, 0).to, 'db');
  assert.equal(items.update(DOC, { key: 'none', name: 'X' }), undefined);
  assert.ok(!items.accepts('has space'));
});

/* The nodes of a dependency graph as Link lists and updates them (service/items/items.ts): a new id carried to every
   dependency that names the old one. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { items } from '../service/items/items';
import type { DependencyDocument } from '../document';

const DOC = {
  elements: [
    { id: 'api', label: 'API' },
    { id: 'db', label: 'Database' },
  ],
  relations: [{ from: 'api', to: 'db' }],
} as unknown as DependencyDocument;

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
  const updated = items.update(DOC, { key: 'db', newId: 'store', name: 'Store' }) as any;
  assert.deepEqual(updated.elements[1], { id: 'store', label: 'Store' });
  assert.deepEqual(updated.relations[0], { from: 'api', to: 'store' });
  assert.equal((DOC as any).relations[0].to, 'db');
  assert.equal(items.update(DOC, { key: 'none', name: 'X' }), undefined);
  assert.ok(!items.accepts('has space'));
});

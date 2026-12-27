/* The nodes of a Sankey diagram as Link lists and updates them (service/items/items.ts): each by its id, and a new id
   carried to every flow that names the old one. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { items } from '../service/items/items';
import type { SankeyDocument } from '../document';
import { nth, present } from '../../../../../core/platform/present';

const DOC: SankeyDocument = {
  sankey: 1,
  nodes: [
    { id: 'income', name: 'Income' },
    { id: 'tax', name: 'Tax' },
    { id: 'net', name: '' },
  ],
  flows: [
    { id: 'f1', from: 'income', to: 'tax', value: 20 },
    { id: 'f2', from: 'income', to: 'net', value: 60 },
  ],
};

test('a Sankey diagram lists its nodes by id, one without a name by its id', () => {
  assert.deepEqual(
    items.items(DOC).map(one => [one.key, one.name, one.path]),
    [
      ['income', 'Income', []],
      ['tax', 'Tax', []],
      ['net', 'net', []],
    ],
  );
});

test('a node that takes a new id takes it in the flows that name it too', () => {
  const updated = present(
    items.update(DOC, { key: 'income', newId: 'revenue', name: 'Revenue' }),
    "items.update(DOC, { key: 'income', newId: 'revenue', name...",
  );
  assert.deepEqual(updated.nodes[0], { id: 'revenue', name: 'Revenue' });
  assert.deepEqual(
    updated.flows.map(flow => flow.from),
    ['revenue', 'revenue'],
  );
  assert.equal(nth(DOC.flows, 0).from, 'income');
  assert.equal(items.update(DOC, { key: 'none', name: 'X' }), undefined);
  assert.ok(!items.accepts('has space'));
});

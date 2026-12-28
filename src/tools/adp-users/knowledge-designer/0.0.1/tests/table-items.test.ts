/* The rows of a knowledge table as Link lists and updates them (service/items/items.ts): each by its id and its title,
   and a new id carried to the relations of the table that name the row and to the groups of a view grouped by one. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { items } from '../service/items/items';
import type { KnowledgeTableDocument } from '../document';
import { nth, present } from '../../../../../core/platform/present';
import { standIn } from '../../../../../../test/support/stand-in';

const table = (): KnowledgeTableDocument => ({
  properties: [
    { id: 'name', name: 'Name', type: 'text', title: true },
    { id: 'parent', name: 'Parent', type: 'relation', parent: true, limit: 'one' },
    { id: 'elsewhere', name: 'Elsewhere', type: 'relation', target: 'other' },
  ],
  views: [{ id: 'all', name: 'All', groupBy: 'parent', collapsed: ['grid'], groupOrder: ['grid', 'none'] }],
  rows: [
    { id: 'grid', cells: [{ property: 'name', text: 'Grid' }] },
    {
      id: 'meter',
      cells: [
        { property: 'name', text: 'Meter' },
        { property: 'parent', rows: [{ row: 'grid' }] },
        { property: 'elsewhere', rows: [{ row: 'grid' }] },
      ],
    },
    { id: 'blank' },
    { id: 'abc0123xyz', cells: [{ property: 'name', text: 'Linked' }] },
    { id: '0b2f7k3m9q1x5z8c4v6n0p2r7', cells: [{ property: 'name', text: 'New' }] },
  ],
});
const DOC = standIn<Parameters<typeof items.items>[0]>({ identity: {}, table: table() });

test('a knowledge table lists its rows by title: by their ShortGuid, or the id Link gave them before, and else by their place', () => {
  assert.deepEqual(
    items.items(DOC).map(one => [one.key, one.id, one.name]),
    [
      ['@grid', undefined, 'Grid'],
      ['@meter', undefined, 'Meter'],
      ['@blank', undefined, 'Untitled'],
      ['abc0123xyz', 'abc0123xyz', 'Linked'],
      ['0b2f7k3m9q1x5z8c4v6n0p2r7', '0b2f7k3m9q1x5z8c4v6n0p2r7', 'New'],
    ],
  );
});

test('a row that takes a new id takes it in the relations of its table and the groups of its view', () => {
  const updated = present(
    items.update(DOC, { key: '@grid', newId: 'net0000001', name: 'Net' }),
    "items.update(DOC, { key: '@grid', newId: 'net0000001', na...",
  ).table;
  assert.equal(nth(updated.rows, 0).id, 'net0000001');
  assert.deepEqual(nth(updated.rows, 0).cells, [{ property: 'name', text: 'Net' }]);
  assert.deepEqual(nth(present(nth(updated.rows, 1).cells, 'updated.rows[1].cells'), 1).rows, [{ row: 'net0000001' }]);
  /* a relation that names rows of another table is not about this row */
  assert.deepEqual(nth(present(nth(updated.rows, 1).cells, 'updated.rows[1].cells'), 2).rows, [{ row: 'grid' }]);
  assert.deepEqual(nth(updated.views, 0).collapsed, ['net0000001']);
  assert.deepEqual(nth(updated.views, 0).groupOrder, ['net0000001', 'none']);
  /* the document given is not changed */
  assert.equal(nth(DOC.table.rows, 0).id, 'grid');
});

test('a row without a title cell gets one, and an unknown row is not updated', () => {
  const updated = present(
    items.update(DOC, { key: '@blank', name: 'Blank' }),
    "items.update(DOC, { key: '@blank', name: 'Blank' })",
  ).table;
  assert.deepEqual(nth(updated.rows, 2).cells, [{ property: 'name', text: 'Blank' }]);
  assert.equal(items.update(DOC, { key: '@gone', name: 'X' }), undefined);
  /* a row Link gave an id is known by it, and not by its place */
  assert.equal(items.update(DOC, { key: '@abc0123xyz', name: 'X' }), undefined);
  assert.equal(
    nth(
      present(
        nth(
          present(
            items.update(DOC, { key: 'abc0123xyz', name: 'Again' }),
            "items.update(DOC, { key: 'abc0123xyz', name: 'Again' })",
          ).table.rows,
          3,
        ).cells,
        "present(items.update(DOC, { key: 'abc0123xyz', name: 'Aga...",
      ),
      0,
    ).text,
    'Again',
  );
  assert.equal(items.accepts('two words'), false);
  /* a row takes a ShortGuid, never an id of an older shape (Link gives the padded one, src/core/platform/ids.ts) */
  assert.equal(items.accepts('abc0123xyz'), false);
  assert.equal(items.accepts('32j9m7wcwxkj930yi065jviin'), true);
  assert.equal(items.accepts('n6oxyacaqa16'), false);
  assert.equal(items.accepts('row1'), false);
});

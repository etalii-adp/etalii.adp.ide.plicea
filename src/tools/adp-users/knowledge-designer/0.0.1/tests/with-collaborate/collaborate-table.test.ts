/* A knowledge table shared with others (spec 102, applied to the knowledge designer): the table, its properties, views
   and rows as objects with ids and orders, a moved row as the only object that changes, two cells of one row changed
   by two people at once both kept, Undo of one's own cell, and a whole collaboration of a host's page with two guests,
   where every page ends with the same table. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { collaborateOf } from '../../../../../base/collaborate/0.0.1/client/public';
import { Hostings, type Page } from '../../../../../base/collaborate/0.0.1/client/public';
import type { Item } from '../../../../../../core/client/portal/ide/types';
import type { KnowledgeTableDocument } from '../../document';
import { TABLE_LINES, tableDocOf, tableOfLine, tableSharedOf } from '../../service/collaborate/objects';
import { sharedFormOf } from '../../../../../base/collaborate/0.0.1/service/public';
import { GuestCollaboration } from '../../../../../ide/ide-collaboration/0.0.1/client/public';
import { linkOf } from '../../../../../ide/ide-collaboration/0.0.1/client/public';
import { ordersOf } from '../../../../../base/collaborate/0.0.1/service/public';
import { applied, changeOf, mergedChange, sentChange, Steps } from '../../../../../ide/ide-collaboration/0.0.1/public';
import { Room, settle } from '../../../../../../../test/support/for-tools';
import { nth, present } from '../../../../../../core/platform/present';
import { standIn } from '../../../../../../../test/support/stand-in';

const table = (): KnowledgeTableDocument => ({
  activeView: 'board',
  properties: [
    { id: 'name', name: 'Name', type: 'text', title: true },
    {
      id: 'state',
      name: 'State',
      type: 'selection',
      options: [
        { id: 'new', name: 'New', colour: 'blue' },
        { id: 'done', name: 'Done' },
      ],
    },
    { id: 'size', name: 'Size', type: 'number' },
  ],
  views: [
    { id: 'all', name: 'All' },
    {
      id: 'board',
      name: 'Board',
      groupBy: 'state',
      sorts: [{ property: 'size', direction: 'descending' }],
      filter: [{ match: 'any', conditions: [{ property: 'size', operator: 'greater-than', number: 1 }] }],
      columns: [{ property: 'size', width: 80 }],
    },
  ],
  rows: [
    {
      id: 'a',
      cells: [
        { property: 'name', text: 'Hydrogen' },
        { property: 'state', option: 'new' },
      ],
    },
    { id: 'b', cells: [{ property: 'name', text: 'Smart meters' }] },
    { id: 'c' },
  ],
});
/* a table as JSON has it, with its members in one order */
const plain = (doc: unknown): unknown => {
  const sortedOf = (value: unknown): unknown =>
    Array.isArray(value)
      ? value.map(sortedOf)
      : value && typeof value === 'object'
        ? Object.fromEntries(
            Object.keys(value)
              .sort()
              .map(key => [key, sortedOf((value as Record<string, unknown>)[key])]),
          )
        : value;
  return sortedOf(JSON.parse(JSON.stringify(doc ?? null)));
};

test('a knowledge table is its objects and back, and a line it cannot hold is refused', () => {
  const form = present(sharedFormOf('knowledge-designer'), "sharedFormOf('knowledge-designer')");
  assert.equal(form.fileKind, 'adp/knowledge-designer@0.0.1');
  const shared = tableSharedOf(ordersOf, table());
  assert.deepEqual(plain(tableDocOf(shared)), plain(table()));
  assert.deepEqual(
    shared.objects.map(object => object.id),
    ['table', 'p.name', 'p.state', 'p.size', 'v.all', 'v.board', 'r.a', 'r.b', 'r.c'],
  );
  for (const object of shared.objects) {
    assert.deepEqual(tableOfLine(TABLE_LINES.lineOf(object)), object);
  }
  /* a property of a type the table has not, a row with a cell of two values, and an unknown member */
  assert.equal(tableOfLine('{"id":"p.x","t":"p","order":1,"name":"X","type":"colour"}'), undefined);
  assert.equal(tableOfLine('{"id":"r.x","t":"r","order":1,"c.name":{"text":"a","number":1}}'), undefined);
  assert.equal(tableOfLine('{"id":"v.x","t":"v","order":1,"name":"X","script":"run()"}'), undefined);
  assert.equal(tableOfLine('{"id":"x.x","t":"r","order":1}'), undefined);
  /* a filter nested deeper than a view's filter may be */
  const deep = { match: 'all', conditions: [{ match: 'all', conditions: [{ match: 'all', conditions: [] }] }] };
  assert.equal(tableOfLine(JSON.stringify({ id: 'v.x', t: 'v', order: 1, name: 'X', filter: [deep] })), undefined);
});

test('the orders of a list keep what they can, and a moved row is the only object that changes', () => {
  const was = new Map([
    ['a', 1],
    ['b', 2],
    ['c', 3],
    ['d', 4],
  ]);
  assert.deepEqual(ordersOf(['a', 'b', 'c', 'd'], was), [1, 2, 3, 4]);
  assert.deepEqual(ordersOf(['d', 'a', 'b', 'c'], was), [0, 1, 2, 3]);
  /* of two runs as long, one keeps its numbers and one object changes */
  assert.deepEqual(ordersOf(['a', 'c', 'b', 'd'], was), [1, 1.5, 2, 4]);
  assert.deepEqual(ordersOf(['a', 'b', 'x', 'c', 'd', 'y'], was), [1, 2, 2.5, 3, 4, 5]);
  assert.deepEqual(ordersOf(['x', 'y'], new Map()), [1, 2]);
  const before = tableSharedOf(ordersOf, table());
  const moved = table();
  moved.rows = [nth(moved.rows, 2), nth(moved.rows, 0), nth(moved.rows, 1)];
  const change = changeOf(before, tableSharedOf(ordersOf, moved, before), TABLE_LINES);
  assert.deepEqual(
    change.set.map(object => object.id),
    ['r.c'],
  );
  assert.deepEqual(
    tableDocOf(applied(before, change, TABLE_LINES)).rows.map(row => row.id),
    ['c', 'a', 'b'],
  );
});

test('two people who change two cells of one row both keep their change, and Undo takes back only its own cell', () => {
  const before = tableSharedOf(ordersOf, table());
  const named = table();
  nth(named.rows, 1).cells = [{ property: 'name', text: 'Meters' }];
  const sized = table();
  present(nth(sized.rows, 1).cells, 'sized.rows[1].cells').push({ property: 'size', number: 3 });
  const one = sentChange(changeOf(before, tableSharedOf(ordersOf, named, before), TABLE_LINES), before, TABLE_LINES);
  const two = sentChange(changeOf(before, tableSharedOf(ordersOf, sized, before), TABLE_LINES), before, TABLE_LINES);
  /* each travels as its lines and is read back at the host */
  const read = (change: typeof one) => ({
    set: change.set.map(object =>
      present(tableOfLine(TABLE_LINES.lineOf(object)), 'tableOfLine(TABLE_LINES.lineOf(object))'),
    ),
    remove: change.remove,
  });
  const steps = new Steps(() => 'Ana', TABLE_LINES);
  const first = mergedChange(before, read(one), TABLE_LINES);
  steps.did('ana', 'Rename', before, first);
  const middle = applied(before, first, TABLE_LINES);
  const second = mergedChange(middle, read(two), TABLE_LINES);
  steps.did('bo', 'Size', middle, second);
  const after = applied(middle, second, TABLE_LINES);
  assert.deepEqual(nth(tableDocOf(after).rows, 1).cells, [
    { property: 'name', text: 'Meters' },
    { property: 'size', number: 3 },
  ]);
  const taken = steps.undo('ana', after);
  assert.ok('change' in taken);
  assert.deepEqual(nth(tableDocOf(applied(after, taken.change, TABLE_LINES)).rows, 1).cells, [
    { property: 'name', text: 'Smart meters' },
    { property: 'size', number: 3 },
  ]);
});

/* ---- a whole collaboration ---------------------------------------------------------------------------------- */

const ROOT = standIn<Item>({ id: 'root000000', name: 'Atlas Platform', kind: 'structure-solution', parent: null });
const TABLE = standIn<Item>({ id: 'tabl000000', name: 'Technologies', kind: 'knowledge-designer', parent: ROOT });

function page(start: KnowledgeTableDocument) {
  const room = new Room();
  let doc: unknown = JSON.parse(JSON.stringify(start));
  const ide: Page = {
    doc: () => doc,
    write: (_item, next) => {
      doc = JSON.parse(JSON.stringify(next));
      return Promise.resolve();
    },
    now: item => item,
    onArrive: () => () => undefined,
    redraw: () => undefined,
    wire: () => room.join(),
    sharedView: () => 'https://example.test/adp/collaborate/',
  };
  const hostings = new Hostings(ide);
  return {
    room,
    hostings,
    collaborate: collaborateOf(hostings, () => undefined),
    doc: () => doc as KnowledgeTableDocument,
  };
}
function guest(room: Room, address: string, name: string) {
  const parts = linkOf(new URL(address).hash);
  assert.ok(!('wrong' in parts));
  const told = { doc: undefined as KnowledgeTableDocument | undefined, kind: '' };
  const collaboration = new GuestCollaboration(room.join(), parts.host, sharedFormOf, {
    drawing: (shared, identity, kind) => {
      told.doc = kind.docOf(shared) as KnowledgeTableDocument;
      told.kind = identity.kind;
    },
  });
  collaboration.join(parts.link, name);
  return { collaboration, told };
}

test('a knowledge table is shared: Collaborate is offered on it, and every page ends alike', async () => {
  const host = page(table());
  const offered = host.collaborate.offer(TABLE);
  assert.ok(offered && typeof offered === 'object' && 'label' in offered);
  const { link } = await host.hostings.start(TABLE, { name: 'Peter', access: 'edit' });
  await settle();
  const ana = guest(host.room, link, 'Ana');
  const bo = guest(host.room, link, 'Bo');
  await settle();
  assert.equal(
    ana.told.kind,
    present(sharedFormOf('knowledge-designer'), "sharedFormOf('knowledge-designer')").fileKind,
  );
  assert.deepEqual(plain(ana.told.doc), plain(host.doc()));
  /* Ana renames Hydrogen while Bo adds a row and the host moves Smart meters to the top */
  const renamed = structuredClone(present(ana.told.doc, 'ana.told.doc'));
  nth(present(nth(renamed.rows, 0).cells, 'renamed.rows[0].cells'), 0).text = 'Green hydrogen';
  ana.collaboration.changed(renamed, 'Change');
  const grown = structuredClone(present(bo.told.doc, 'bo.told.doc'));
  grown.rows.push({ id: 'd', cells: [{ property: 'name', text: 'Heat pumps' }] });
  bo.collaboration.changed(grown, 'Change');
  const moved = structuredClone(host.doc());
  moved.rows = [nth(moved.rows, 1), nth(moved.rows, 0), nth(moved.rows, 2)];
  await present(host.hostings.of(TABLE), 'host.hostings.of(TABLE)').collaboration.hostChanged(moved, 'Change');
  await settle();
  assert.deepEqual(
    host.doc().rows.map(row => row.cells?.[0]?.text ?? ''),
    ['Smart meters', 'Green hydrogen', '', 'Heat pumps'],
  );
  assert.deepEqual(plain(ana.told.doc), plain(host.doc()));
  assert.deepEqual(plain(bo.told.doc), plain(host.doc()));
  /* Bo takes back his own row, and Ana's rename and the host's move stay */
  bo.collaboration.undo();
  await settle();
  assert.deepEqual(
    host.doc().rows.map(row => row.id),
    ['b', 'a', 'c'],
  );
  assert.equal(nth(present(nth(host.doc().rows, 1).cells, 'host.doc().rows[1].cells'), 0).text, 'Green hydrogen');
  assert.deepEqual(plain(ana.told.doc), plain(host.doc()));
  await host.hostings.stopAll();
});

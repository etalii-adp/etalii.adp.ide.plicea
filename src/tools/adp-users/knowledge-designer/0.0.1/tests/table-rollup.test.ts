/* A rollup of a knowledge table (Peter, 2026-12-16), as Notion's: what the rows and items a relation names hold, or
   the rows and items a row is linked with (ide-links), each value or a calculation of them; how it is set, kept in the
   file and told to the agent. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { KnowledgeTableDocument } from '../document';
import * as on from '../format/operations';
import { rolledUp, rollupShows, type Reach } from '../client/rollup';
import { readTable, writeTable } from '../disk/disk';
import { agent } from '../service/agent/agent';
import { present } from '../../../../../core/platform/present';
import { shownAs, UNNAMED } from '../format/query/values';

const OWN = 'cj8pkwig2c0z648oyjl1ljawa';
const TEAM = 't3amt4b1e000000000000000';
const MAP = 'm1ndm4pd0cum3ntid00000000';
const LINK_ID = 'k3x9a0b1c2';

/* the other table: people with a role and the hours they have */
const team: KnowledgeTableDocument = {
  properties: [
    { id: 'name', name: 'Name', type: 'text', title: true },
    {
      id: 'role',
      name: 'Role',
      type: 'selection',
      options: [
        { id: 'dev', name: 'Developer' },
        { id: 'qa', name: 'Tester' },
      ],
    },
    { id: 'hours', name: 'Hours', type: 'number' },
  ],
  views: [{ id: 'all', name: 'All' }],
  rows: [
    {
      id: 'ann',
      cells: [
        { property: 'name', text: 'Ann' },
        { property: 'role', option: 'dev' },
        { property: 'hours', number: 8 },
      ],
    },
    {
      id: 'bob',
      cells: [
        { property: 'name', text: 'Bob' },
        { property: 'role', option: 'qa' },
        { property: 'hours', number: 4.5 },
      ],
    },
    {
      id: LINK_ID,
      cells: [
        { property: 'name', text: 'Cy' },
        { property: 'role', option: 'dev' },
      ],
    },
  ],
};
/* this table: work that names people by two relations to the team table, and ideas by a relation to a mind map */
const work = (): KnowledgeTableDocument => ({
  properties: [
    { id: 'name', name: 'Name', type: 'text', title: true },
    { id: 'who', name: 'Who', type: 'relation', target: TEAM },
    { id: 'named', name: 'Named', type: 'relation', target: TEAM },
    { id: 'ideas', name: 'Ideas', type: 'relation', target: MAP },
  ],
  views: [{ id: 'all', name: 'All' }],
  rows: [
    {
      id: LINK_ID,
      cells: [
        { property: 'name', text: 'Build' },
        { property: 'who', rows: [{ row: 'ann' }, { row: 'bob' }] },
        { property: 'named', rows: [{ row: '@bob' }, { row: LINK_ID }] },
        { property: 'ideas', rows: [{ row: 'n1' }, { row: 'gone' }] },
      ],
    },
  ],
});
const reach: Reach = {
  related: property => (property.target === TEAM ? team : undefined),
  tableOf: item => (item === TEAM ? team : undefined),
  linked: [
    {
      itemId: OWN,
      name: 'Work',
      kind: 'knowledge-designer',
      path: [],
      items: [{ key: LINK_ID, id: LINK_ID, name: 'Build', path: [], uses: 1 }],
    },
    {
      itemId: TEAM,
      name: 'Team',
      kind: 'knowledge-designer',
      path: [],
      items: [{ key: LINK_ID, id: LINK_ID, name: 'Cy', path: [], uses: 1 }],
    },
    {
      itemId: MAP,
      name: 'Ideas',
      kind: 'knowledge-mind-map',
      path: [],
      items: [
        { key: 'n1', id: 'n1', name: 'Pairing', path: [], uses: 1 },
        { key: 'n2', id: LINK_ID, name: 'Build it', path: [], uses: 1 },
      ],
    },
  ],
  named: () => UNNAMED,
  itemName: () => undefined,
  own: OWN,
};
const rollup = (doc: KnowledgeTableDocument, to: Parameters<typeof on.createRollup>[2]): string => {
  const made = on.createRollup(doc, 'Rolled', to);
  assert.equal(made.refused, undefined);
  return present(made.made, 'made.made');
};
const shown = (doc: KnowledgeTableDocument, id: string): string[] =>
  rolledUp(
    doc,
    present(
      doc.properties.find(one => one.id === id),
      'doc.properties.find(one => one.id === id)',
    ),
    present(doc.rows[0], 'doc.rows[0]'),
    reach,
  );

test('a rollup through a relation shows a property of the rows it names, each value or a calculation', () => {
  const doc = work();
  const names = rollup(doc, { via: 'who' });
  assert.deepEqual(shown(doc, names), ['Ann', 'Bob']);
  const roles = rollup(doc, { via: 'who', shows: 'role' });
  assert.deepEqual(shown(doc, roles), ['Developer', 'Tester']);
  const hours = rollup(doc, { via: 'who', shows: 'hours', calculate: 'sum' });
  assert.deepEqual(shown(doc, hours), ['12.5']);
  assert.equal(on.setRollup(doc, hours, { calculate: 'count-all' }).refused, undefined);
  assert.deepEqual(shown(doc, hours), ['2']);
  /* what it can show: the name of each, its hierarchical name, or a property of the table the relation names rows of */
  assert.deepEqual(
    rollupShows(doc, { via: 'who' }, reach)?.map(([id]) => id),
    ['', '/', 'role', 'hours'],
  );
});

test('a rollup through a relation shows the rows of a table it names, also by the keys of before, and the names of the items of another document', () => {
  const doc = work();
  const roles = rollup(doc, { via: 'named', shows: 'role' });
  assert.deepEqual(shown(doc, roles), ['Tester', 'Developer']);
  const ideas = rollup(doc, { via: 'ideas' });
  assert.deepEqual(shown(doc, ideas), ['Pairing', 'gone']);
  const count = rollup(doc, { via: 'ideas', calculate: 'count-values' });
  assert.deepEqual(shown(doc, count), ['2']);
});

test('a rollup of the linked rows shows what the rows and items a row shares its id with hold, by the name of a property', () => {
  const doc = work();
  const names = rollup(doc, { via: 'linked' });
  assert.deepEqual(shown(doc, names), ['Cy', 'Build it']);
  const roles = rollup(doc, { via: 'linked', shows: 'ROLE' });
  assert.deepEqual(shown(doc, roles), ['Developer']);
  assert.equal(rollupShows(doc, { via: 'linked' }, reach), null);
  /* a row that Link never gave an id is linked with nothing */
  present(doc.rows[0], 'doc.rows[0]').id = 'row1';
  assert.deepEqual(shown(doc, names), []);
});

test('a rollup fetches through a relation only, holds nothing, and fetches nothing once that is deleted', () => {
  const doc = work();
  assert.equal(on.createRollup(doc, 'Odd', { via: 'name' }).refused, on.ROLLUP_FROM);
  const made = rollup(doc, { via: 'who', shows: 'role' });
  assert.equal(on.setRollup(doc, made, { via: 'name' }).refused, on.ROLLUP_FROM);
  /* another source forgets what was shown of the one before */
  assert.equal(on.setRollup(doc, made, { via: 'named' }).refused, undefined);
  assert.equal(
    present(
      doc.properties.find(one => one.id === made),
      'doc.properties.find(one => one.id === made)',
    ).shows,
    undefined,
  );
  on.deleteProperty(doc, 'named');
  assert.equal(
    present(
      doc.properties.find(one => one.id === made),
      'doc.properties.find(one => one.id === made)',
    ).via,
    undefined,
  );
  assert.deepEqual(shown(doc, made), []);
});

test('the file keeps what a rollup fetches, shows and calculates', () => {
  const doc = work();
  rollup(doc, { via: 'who', shows: 'hours', calculate: 'average' });
  rollup(doc, { via: 'linked', shows: 'Role of it' });
  const base = readTable(
    `id: ${OWN}\nname: "Work"\nkind: adp/knowledge-designer@0.0.1\nproperties:\n  - { id: name, name: "Name", type: text, title: true }\nviews:\n  - { id: all, name: "All" }\n`,
  );
  assert.ok(!('error' in base));
  const text = writeTable(base.identity, doc);
  assert.match(text, /type: rollup, via: who, shows: hours, calculate: average/);
  const read = readTable(text);
  assert.ok(!('error' in read));
  assert.deepEqual(read.table, doc);
});

test('the agent adds a rollup, sets what it shows, reads it in the table, and never sets its cells', () => {
  const source = `id: ${OWN}\nname: "Work"\nkind: adp/knowledge-designer@0.0.1\nproperties:\n  - { id: name, name: "Name", type: text, title: true }\n  - { id: who, name: "Who", type: relation, target: ${TEAM} }\nviews:\n  - { id: all, name: "All" }\nrows:\n  - { id: a, cells: [{ property: name, text: "A" }] }\n`;
  const run = (doc: ReturnType<typeof agent.read>, name: string, args: Record<string, unknown>) =>
    present(
      agent.functions.find(fn => fn.name === name),
      'agent.functions.find(fn => fn.name === name)',
    ).run(doc, args);
  let doc = agent.read(source);
  doc = present(
    run(doc, 'add_property', { name: 'Roles', type: 'rollup', via: 'Who', shows: 'role' }).document,
    "run(doc, 'add_property', { name: 'Roles', type: 'rollup',...",
  );
  const roles = present(
    doc.table.properties.find(one => one.name === 'Roles'),
    "doc.table.properties.find(one => one.name === 'Roles')",
  );
  assert.deepEqual([roles.type, roles.via, roles.shows], ['rollup', 'who', 'role']);
  doc = present(
    run(doc, 'set_rollup', { property: 'Roles', calculate: 'count-unique' }).document,
    "run(doc, 'set_rollup', { property: 'Roles', calculate: 'c...",
  );
  assert.match(
    agent.describe(doc),
    /"Roles" .*rollup; fetched from "Who", showing property role, calculated as count-unique/,
  );
  assert.throws(() => run(doc, 'set_cell', { rows: ['A'], property: 'Roles', value: 'x' }), /never set/);
  assert.throws(() => run(doc, 'set_rollup', { property: 'Who', via: 'linked' }), /no rollup/);
  assert.throws(() => run(doc, 'add_property', { name: 'Odd', type: 'text', via: 'Who' }), /Only a rollup/);
});

/* places, each under the one it is in by the parent relation of the table */
const places = (): KnowledgeTableDocument => ({
  properties: [
    { id: 'name', name: 'Name', type: 'text', title: true },
    { id: 'in', name: 'In', type: 'relation', parent: true, limit: 'one' },
    { id: 'near', name: 'Near', type: 'relation' },
  ],
  views: [{ id: 'all', name: 'All' }],
  rows: [
    {
      id: 'berlin',
      cells: [
        { property: 'name', text: 'Berlin' },
        { property: 'in', rows: [{ row: 'germany' }] },
        { property: 'near', rows: [{ row: 'potsdam' }] },
      ],
    },
    {
      id: 'germany',
      cells: [
        { property: 'name', text: 'Germany' },
        { property: 'in', rows: [{ row: 'europe' }] },
      ],
    },
    { id: 'europe', cells: [{ property: 'name', text: 'Europe' }] },
    {
      id: 'potsdam',
      cells: [
        { property: 'name', text: 'Potsdam' },
        { property: 'in', rows: [{ row: 'germany' }] },
      ],
    },
  ],
});
const placesReach: Reach = { ...reach, related: () => undefined };
const ofRow = (doc: KnowledgeTableDocument, id: string, row: number): string[] =>
  rolledUp(
    doc,
    present(
      doc.properties.find(one => one.id === id),
      'doc.properties.find(one => one.id === id)',
    ),
    present(doc.rows[row], 'doc.rows[row]'),
    { ...placesReach, related: () => doc },
  );

test('a rollup of the row itself shows its hierarchical name: the names of the rows it is under, then its own', () => {
  const doc = places();
  const where = rollup(doc, { via: 'itself' });
  /* from the row itself it shows the hierarchical name unless it is told otherwise */
  assert.equal(
    present(
      doc.properties.find(one => one.id === where),
      'doc.properties.find(one => one.id === where)',
    ).shows,
    '/',
  );
  assert.deepEqual(ofRow(doc, where, 0), ['Europe / Germany / Berlin']);
  assert.deepEqual(ofRow(doc, where, 2), ['Europe']);
  /* through a relation, of each row it names */
  const near = rollup(doc, { via: 'near', shows: '/' });
  assert.deepEqual(ofRow(doc, near, 0), ['Europe / Germany / Potsdam']);
  /* rows under each other in a loop: each name once */
  present(present(doc.rows[2], 'doc.rows[2]').cells, "present(doc.rows[2], 'doc.rows[2]').cells").push({
    property: 'in',
    rows: [{ row: 'berlin' }],
  });
  assert.deepEqual(ofRow(doc, where, 0), ['Europe / Germany / Berlin']);
  /* the file keeps it, and the agent says it */
  const base = readTable(
    `id: ${OWN}\nname: "Places"\nkind: adp/knowledge-designer@0.0.1\nproperties:\n  - { id: name, name: "Name", type: text, title: true }\nviews:\n  - { id: all, name: "All" }\n`,
  );
  assert.ok(!('error' in base));
  const read = readTable(writeTable(base.identity, doc));
  assert.ok(!('error' in read));
  assert.deepEqual(read.table, doc);
});

test('a hierarchical name walks up every row above, also where no relation nests the rows (Peter, 2026-12-17)', () => {
  /* the relation that says which row a row is under is not marked as the one that nests the rows */
  const doc = places();
  delete present(doc.properties[1], 'doc.properties[1]').parent;
  doc.properties.splice(2, 1);
  const where = rollup(doc, { via: 'itself' });
  assert.deepEqual(ofRow(doc, where, 0), ['Europe / Germany / Berlin']);
  /* through that relation, the row's own path still, its own name last (Peter, 2026-12-17 14:10) */
  const above = rollup(doc, { via: 'in', shows: '/' });
  assert.deepEqual(ofRow(doc, above, 0), ['Europe / Germany / Berlin']);
  assert.deepEqual(ofRow(doc, above, 2), ['Europe']);
  /* and named by the column the rollup says, the row's own name too */
  doc.properties.push({ id: 'code', name: 'Code', type: 'text' });
  present(present(doc.rows[0], 'doc.rows[0]').cells, "present(doc.rows[0], 'doc.rows[0]').cells").push({
    property: 'code',
    text: 'BER',
  });
  present(present(doc.rows[1], 'doc.rows[1]').cells, "present(doc.rows[1], 'doc.rows[1]').cells").push({
    property: 'code',
    text: 'DE',
  });
  on.setRollup(doc, above, { nameFrom: 'code' });
  assert.deepEqual(ofRow(doc, above, 0), ['Europe / DE / BER']);
  /* through the relation that nests the rows, the same */
  const nested = places();
  const path = rollup(nested, { via: 'in', shows: '/' });
  assert.deepEqual(ofRow(nested, path, 0), ['Europe / Germany / Berlin']);
  /* through another relation of the table to itself, the path of each row it names */
  const near = rollup(nested, { via: 'near', shows: '/' });
  assert.deepEqual(ofRow(nested, near, 0), ['Europe / Germany / Potsdam']);
  /* a relation of this table that holds any number, the only one: it is walked too */
  const loose = places();
  loose.properties = loose.properties.filter(one => one.id !== 'near');
  delete present(loose.properties[1], 'loose.properties[1]').parent;
  delete present(loose.properties[1], 'loose.properties[1]').limit;
  const named = rollup(loose, { via: 'itself' });
  assert.deepEqual(ofRow(loose, named, 0), ['Europe / Germany / Berlin']);
});

test('a hierarchical name names each row by the property the rollup says: a text, a relation or a rollup', () => {
  const doc = places();
  doc.properties.push({ id: 'code', name: 'Code', type: 'text' });
  for (const [row, code] of [
    [0, 'BER'],
    [1, 'DE'],
    [2, 'EU'],
  ] as const) {
    present(present(doc.rows[row], 'doc.rows[row]').cells, "present(doc.rows[row], 'doc.rows[row]').cells").push({
      property: 'code',
      text: code,
    });
  }
  const where = rollup(doc, { via: 'itself', nameFrom: 'code' });
  assert.equal(
    present(
      doc.properties.find(one => one.id === where),
      'doc.properties.find(one => one.id === where)',
    ).nameFrom,
    'code',
  );
  assert.deepEqual(ofRow(doc, where, 0), ['EU / DE / BER']);
  /* a row that holds nothing there is named by its title */
  assert.deepEqual(ofRow(doc, where, 3), ['EU / DE / Potsdam']);
  /* by a relation: the rows it names, as it shows them */
  const near = rollup(doc, { via: 'itself', nameFrom: 'near' });
  assert.deepEqual(ofRow(doc, near, 0), ['Europe / Germany / Potsdam']);
  /* by a rollup, which may name by itself: then each is named by its title */
  const codes = rollup(doc, { via: 'itself', shows: 'code' });
  const path = rollup(doc, { via: 'itself', nameFrom: codes });
  assert.deepEqual(ofRow(doc, path, 0), ['EU / DE / BER']);
  on.setRollup(doc, path, { nameFrom: path });
  assert.deepEqual(ofRow(doc, path, 0), ['Europe / Germany / Berlin']);
  /* only a hierarchical name is named by a property, and another source forgets it */
  on.setRollup(doc, where, { shows: 'code' });
  assert.equal(
    present(
      doc.properties.find(one => one.id === where),
      'doc.properties.find(one => one.id === where)',
    ).nameFrom,
    undefined,
  );
  on.setRollup(doc, near, { via: 'in', shows: '/' });
  assert.equal(
    present(
      doc.properties.find(one => one.id === near),
      'doc.properties.find(one => one.id === near)',
    ).nameFrom,
    undefined,
  );
  /* the file keeps it */
  const base = readTable(
    `id: ${OWN}\nname: "Places"\nkind: adp/knowledge-designer@0.0.1\nproperties:\n  - { id: name, name: "Name", type: text, title: true }\nviews:\n  - { id: all, name: "All" }\n`,
  );
  assert.ok(!('error' in base));
  const text = writeTable(base.identity, doc);
  assert.match(text, /shows: "\/", nameFrom: [0-9a-z]+ \}/);
  const read = readTable(text);
  assert.ok(!('error' in read));
  assert.deepEqual(read.table, doc);
});

test('a relation is shown by a rollup of the table it names rows of', () => {
  const doc = places();
  const where = rollup(doc, { via: 'itself' });
  const relation = present(
    doc.properties.find(one => one.id === 'near'),
    "doc.properties.find(one => one.id === 'near')",
  );
  on.setRelationShows(doc, 'near', where);
  const named = (property: Parameters<typeof rolledUp>[1], row: Parameters<typeof rolledUp>[2]) =>
    rolledUp(doc, property, row, { ...placesReach, related: () => doc });
  assert.equal(shownAs(doc, relation.shows, present(doc.rows[3], 'doc.rows[3]'), named), 'Europe / Germany / Potsdam');
  /* without a way to work it out, its title */
  assert.equal(shownAs(doc, relation.shows, present(doc.rows[3], 'doc.rows[3]')), 'Potsdam');
});

test('the agent makes a rollup of the row itself that shows its hierarchical name', () => {
  const source = `id: ${OWN}\nname: "Places"\nkind: adp/knowledge-designer@0.0.1\nproperties:\n  - { id: name, name: "Name", type: text, title: true }\n  - { id: in, name: "In", type: relation, parent: true, limit: one }\nviews:\n  - { id: all, name: "All" }\nrows:\n  - { id: a, cells: [{ property: name, text: "A" }] }\n`;
  const run = (doc: ReturnType<typeof agent.read>, name: string, args: Record<string, unknown>) =>
    present(
      agent.functions.find(fn => fn.name === name),
      'agent.functions.find(fn => fn.name === name)',
    ).run(doc, args);
  let doc = agent.read(source);
  doc = present(
    run(doc, 'add_property', { name: 'Where', type: 'rollup', via: 'itself' }).document,
    "run(doc, 'add_property', { name: 'Where', type: 'rollup',...",
  );
  const set = run(doc, 'set_rollup', { property: 'Where', calculate: '' });
  assert.match(set.said, /fetched from the row itself, showing the hierarchical name of each/);
  doc = present(set.document, 'set.document');
  assert.equal(
    present(
      doc.table.properties.find(one => one.name === 'Where'),
      "doc.table.properties.find(one => one.name === 'Where')",
    ).shows,
    '/',
  );
});

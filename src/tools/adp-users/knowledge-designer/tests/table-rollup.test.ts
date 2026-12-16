/* A rollup of a knowledge table (Peter, 2026-12-16), as Notion's: what the rows a relation or a link names hold, or
   the rows and items a row is linked with (ide-links), each value or a calculation of them; how it is set, kept in the
   file and told to the agent. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { KnowledgeTableDocument } from '../document';
import * as on from '../client/operations';
import { UNNAMED } from '../client/query';
import { rolledUp, rollupShows, type Reach } from '../client/rollup';
import { readTable, writeTable } from '../disk/disk';
import { agent } from '../service/agent/agent';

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
/* this table: work that names people by a relation, by a link to the team table and by a link to a mind map */
const work = (): KnowledgeTableDocument => ({
  properties: [
    { id: 'name', name: 'Name', type: 'text', title: true },
    { id: 'who', name: 'Who', type: 'relation', target: TEAM },
    { id: 'named', name: 'Named', type: 'link', target: TEAM, limit: 'any' },
    { id: 'ideas', name: 'Ideas', type: 'link', target: MAP, limit: 'any' },
  ],
  views: [{ id: 'all', name: 'All' }],
  rows: [
    {
      id: LINK_ID,
      cells: [
        { property: 'name', text: 'Build' },
        { property: 'who', rows: [{ row: 'ann' }, { row: 'bob' }] },
        { property: 'named', items: [{ item: '@bob' }, { item: LINK_ID }] },
        { property: 'ideas', items: [{ item: 'n1' }, { item: 'gone' }] },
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
      kind: 'table',
      path: [],
      items: [{ key: LINK_ID, id: LINK_ID, name: 'Build', path: [], uses: 1 }],
    },
    {
      itemId: TEAM,
      name: 'Team',
      kind: 'table',
      path: [],
      items: [{ key: LINK_ID, id: LINK_ID, name: 'Cy', path: [], uses: 1 }],
    },
    {
      itemId: MAP,
      name: 'Ideas',
      kind: 'mindmap',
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
  return made.made!;
};
const shown = (doc: KnowledgeTableDocument, id: string): string[] =>
  rolledUp(
    doc,
    doc.properties.find(one => one.id === id)!,
    doc.rows[0]!,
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
  /* what it can show: the name of each, or a property of the table the relation names rows of */
  assert.deepEqual(
    rollupShows(doc, { via: 'who' }, reach)?.map(([id]) => id),
    ['', 'role', 'hours'],
  );
});

test('a rollup through a link shows the rows of a table it names by their keys, and the names of other items', () => {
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
  doc.rows[0]!.id = 'row1';
  assert.deepEqual(shown(doc, names), []);
});

test('a rollup fetches through a relation or a link only, holds nothing, and fetches nothing once that is deleted', () => {
  const doc = work();
  assert.equal(on.createRollup(doc, 'Odd', { via: 'name' }).refused, on.ROLLUP_FROM);
  const made = rollup(doc, { via: 'who', shows: 'role' });
  assert.equal(on.setRollup(doc, made, { via: 'name' }).refused, on.ROLLUP_FROM);
  /* another source forgets what was shown of the one before */
  assert.equal(on.setRollup(doc, made, { via: 'named' }).refused, undefined);
  assert.equal(doc.properties.find(one => one.id === made)!.shows, undefined);
  on.deleteProperty(doc, 'named');
  assert.equal(doc.properties.find(one => one.id === made)!.via, undefined);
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
    agent.functions.find(fn => fn.name === name)!.run(doc, args);
  let doc = agent.read(source);
  doc = run(doc, 'add_property', { name: 'Roles', type: 'rollup', via: 'Who', shows: 'role' }).document!;
  const roles = doc.table.properties.find(one => one.name === 'Roles')!;
  assert.deepEqual([roles.type, roles.via, roles.shows], ['rollup', 'who', 'role']);
  doc = run(doc, 'set_rollup', { property: 'Roles', calculate: 'count-unique' }).document!;
  assert.match(
    agent.describe(doc),
    /"Roles" .*rollup; fetched from "Who", showing property role, calculated as count-unique/,
  );
  assert.throws(() => run(doc, 'set_cell', { rows: ['A'], property: 'Roles', value: 'x' }), /never set/);
  assert.throws(() => run(doc, 'set_rollup', { property: 'Who', via: 'linked' }), /no rollup/);
  assert.throws(() => run(doc, 'add_property', { name: 'Odd', type: 'text', via: 'Who' }), /Only a rollup/);
});

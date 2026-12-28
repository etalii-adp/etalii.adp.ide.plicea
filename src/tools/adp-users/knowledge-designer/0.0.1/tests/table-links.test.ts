/* One Relation for every row and item a knowledge table names (Peter, 2026-12-16): a relation names the rows of a
   knowledge table, the items of another document or the items of the project, each by its id, holds one or any number,
   and says the property its rows are shown and searched by. A file of before that held a link reads as a relation, and
   is converted to ids on first use. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PROJECT, type KnowledgeTableDocument } from '../document';
import * as on from '../client/operations';
import { readTable, writeTable } from '../disk/disk';
import { agent } from '../service/agent/agent';
import { present } from '../../../../../core/platform/present';
import { relatedName, valueOf } from '../client/query/values';

const OWN = 'cj8pkwig2c0z648oyjl1ljawa';
const MAP = 'm1ndm4pd0cum3ntid00000000';
const table = (): KnowledgeTableDocument => ({
  properties: [
    { id: 'name', name: 'Name', type: 'text', title: true },
    { id: 'code', name: 'Code', type: 'text' },
  ],
  views: [{ id: 'all', name: 'All' }],
  rows: [
    {
      id: 'a',
      cells: [
        { property: 'name', text: 'A' },
        { property: 'code', text: 'X-1' },
      ],
    },
    { id: 'b', cells: [{ property: 'name', text: 'B' }] },
  ],
});
const HEAD = `id: ${OWN}\nname: "Risks"\nkind: adp/knowledge-designer@0.0.1\n`;

test('a relation names the items of another document or of the project, and holds one or any number', () => {
  const doc = table();
  const made = present(
    on.createRelation(doc, 'Ideas', { target: MAP }).made,
    "on.createRelation(doc, 'Ideas', { target: MAP }).made",
  );
  const ideas = () =>
    present(
      doc.properties.find(one => one.id === made),
      'doc.properties.find(one => one.id === made)',
    );
  assert.equal(ideas().type, 'relation');
  assert.equal(ideas().target, MAP);
  assert.equal(ideas().limit, undefined);
  on.addItem(doc, ['a'], made, 'n1');
  on.addItem(doc, ['a'], made, 'n2');
  on.addItem(doc, ['a'], made, 'n1');
  assert.deepEqual(valueOf(present(doc.rows[0], 'doc.rows[0]'), ideas()), ['n1', 'n2']);
  assert.deepEqual(present(present(doc.rows[0], 'doc.rows[0]').cells, "present(doc.rows[0], 'doc.rows[0]').cells")[2], {
    property: made,
    rows: [{ row: 'n1' }, { row: 'n2' }],
  });
  /* one: a pick takes the place of what it held */
  assert.equal(on.setRelationLimit(doc, made, 'one').refused, undefined);
  on.addItem(doc, ['b'], made, 'n1');
  on.addItem(doc, ['b'], made, 'n2');
  assert.deepEqual(valueOf(present(doc.rows[1], 'doc.rows[1]'), ideas()), ['n2']);
  assert.equal(on.setRelationTarget(doc, made, PROJECT, OWN).refused, undefined);
  assert.equal(ideas().target, PROJECT);
  /* this table, named by its own item, is no target */
  assert.equal(on.setRelationTarget(doc, made, OWN, OWN).refused, undefined);
  assert.equal(ideas().target, undefined);
});

test('a relation says the property its rows are shown and searched by, which goes with another target', () => {
  const doc = table();
  const made = present(
    on.createRelation(doc, 'Next', { shows: 'code' }).made,
    "on.createRelation(doc, 'Next', { shows: 'code' }).made",
  );
  const next = () =>
    present(
      doc.properties.find(one => one.id === made),
      'doc.properties.find(one => one.id === made)',
    );
  assert.equal(next().shows, 'code');
  const named = { row: () => undefined, item: () => undefined };
  assert.equal(relatedName(doc, next(), 'a', named), 'X-1');
  /* a row that has no value for it shows its title */
  assert.equal(relatedName(doc, next(), 'b', named), 'B');
  on.setRelationShows(doc, made, undefined);
  assert.equal(relatedName(doc, next(), 'a', named), 'A');
  on.setRelationShows(doc, made, 'code');
  on.setRelationTarget(doc, made, MAP, OWN);
  assert.equal(next().shows, undefined);
  assert.equal(on.setRelationShows(doc, 'name', 'code').refused, on.OTHER_TYPE);
});

test('a file of before reads its links as relations, marked converted, and is written as relations', () => {
  const read = readTable(
    HEAD +
      'properties:\n  - { id: name, name: "Name", type: text, title: true }\n' +
      `  - { id: one, name: "One", type: link, target: ${MAP} }\n` +
      '  - { id: many, name: "Many", type: link, limit: any }\n' +
      'views:\n  - { id: all, name: "All" }\nrows:\n' +
      '  - { id: a, cells: [{ property: name, text: "A" }, { property: one, item: "@r.0" }, { property: many, items: [{ item: n1 }, { item: n2 }] }] }\n',
  );
  assert.ok(!('error' in read));
  assert.equal(read.table.converted, true);
  const [, one, many] = read.table.properties;
  assert.deepEqual(one, { id: 'one', name: 'One', type: 'relation', target: MAP, limit: 'one' });
  assert.deepEqual(many, { id: 'many', name: 'Many', type: 'relation', target: PROJECT });
  assert.deepEqual(valueOf(present(read.table.rows[0], 'read.table.rows[0]'), present(one, 'one')), ['@r.0']);
  assert.deepEqual(valueOf(present(read.table.rows[0], 'read.table.rows[0]'), present(many, 'many')), ['n1', 'n2']);
  const text = writeTable(read.identity, read.table);
  assert.doesNotMatch(text, /link|item|converted/);
  assert.match(text, /type: relation, target: m1ndm4pd0cum3ntid00000000, limit: one/);
  assert.match(text, /type: relation, target: project \}/);
  assert.match(text, /\{ property: many, rows: \[\{ row: n1 \}, \{ row: n2 \}\] \}/);
  const again = readTable(text);
  assert.ok(!('error' in again));
  assert.equal(again.table.converted, undefined);
  assert.deepEqual(again.table.properties, read.table.properties);
});

test('on first use the rows and items a table of before named by their keys are named by their ids', () => {
  const doc = table();
  doc.converted = true;
  const made = present(
    on.createRelation(doc, 'Ideas', { target: MAP }).made,
    "on.createRelation(doc, 'Ideas', { target: MAP }).made",
  );
  on.addItem(doc, ['a'], made, '@r.0');
  on.addItem(doc, ['a'], made, '@r.1');
  const ids: Record<string, string> = { '@r.0': 'idea00000000000000000000a' };
  assert.deepEqual(
    on.relateByIds(doc, (property, key) => (property.id === made ? ids[key] : undefined)),
    {},
  );
  assert.equal(doc.converted, undefined);
  /* a key no id is known for stays */
  assert.deepEqual(valueOf(present(doc.rows[0], 'doc.rows[0]'), present(doc.properties[2], 'doc.properties[2]')), [
    'idea00000000000000000000a',
    '@r.1',
  ]);
});

test('the agent adds a relation to a document or the project, says what its rows are shown by, and fills it by ids', () => {
  const source =
    HEAD +
    'properties:\n  - { id: name, name: "Name", type: text, title: true }\n  - { id: code, name: "Code", type: text }\nviews:\n  - { id: all, name: "All" }\n';
  const run = (doc: ReturnType<typeof agent.read>, name: string, args: Record<string, unknown>) =>
    present(
      agent.functions.find(fn => fn.name === name),
      'agent.functions.find(fn => fn.name === name)',
    ).run(doc, args);
  let doc = agent.read(source);
  assert.throws(() => run(doc, 'add_property', { name: 'Gone', type: 'link' }), /one of these types/);
  doc = present(
    run(doc, 'add_property', { name: 'Ideas', type: 'relation', target: MAP, holds: 'any' }).document,
    "run(doc, 'add_property', { name: 'Ideas', type: 'relation...",
  );
  doc = present(
    run(doc, 'add_property', { name: 'Owner', type: 'relation', target: 'project', holds: 'one' }).document,
    "run(doc, 'add_property', { name: 'Owner', type: 'relation...",
  );
  doc = present(
    run(doc, 'add_property', { name: 'Next', type: 'relation', shows: 'Code' }).document,
    "run(doc, 'add_property', { name: 'Next', type: 'relation'...",
  );
  doc = present(run(doc, 'add_row', { title: 'A' }).document, "run(doc, 'add_row', { title: 'A' }).document");
  doc = present(
    run(doc, 'set_cell', { rows: ['A'], property: 'Ideas', values: ['n1', 'n2'] }).document,
    "run(doc, 'set_cell', { rows: ['A'], property: 'Ideas', va...",
  );
  doc = present(
    run(doc, 'set_cell', { rows: ['A'], property: 'Next', value: 'A' }).document,
    "run(doc, 'set_cell', { rows: ['A'], property: 'Next', val...",
  );
  const described = agent.describe(doc);
  assert.match(described, /rows or items of the document of item m1ndm4pd0cum3ntid00000000 .*, holds any number/);
  assert.match(described, /"Owner".*items of the project \(by their ids\), holds one/);
  assert.match(described, /"Next".*rows of this table, holds any number, shown by "Code"/);
  doc = present(
    run(doc, 'remove_item_from_cell', { rows: ['A'], property: 'Ideas', value: 'n1' }).document,
    "run(doc, 'remove_item_from_cell', { rows: ['A'], property...",
  );
  const ideas = present(
    doc.table.properties.find(one => one.name === 'Ideas'),
    "doc.table.properties.find(one => one.name === 'Ideas')",
  );
  assert.deepEqual(valueOf(present(doc.table.rows[0], 'doc.table.rows[0]'), ideas), ['n2']);
  const set = run(doc, 'set_relation', { property: 'Next', shows: '' });
  assert.match(set.said, /rows of this table, holds any number\.$/);
  doc = present(
    run(present(set.document, 'set.document'), 'set_relation', { property: 'Ideas', target: 'project', holds: 'one' })
      .document,
    "run(present(set.document, 'set.document'), 'set_relation'...",
  );
  assert.deepEqual(
    (({ target, limit }) => ({ target, limit }))(
      present(
        doc.table.properties.find(one => one.name === 'Ideas'),
        "doc.table.properties.find(one => one.name === 'Ideas')",
      ),
    ),
    { target: PROJECT, limit: 'one' },
  );
  assert.throws(() => run(doc, 'set_relation', { property: 'Code', shows: '' }), /no relation/);
  assert.throws(() => run(doc, 'add_property', { name: 'Odd', type: 'text', holds: 'one' }), /Only a relation/);
});

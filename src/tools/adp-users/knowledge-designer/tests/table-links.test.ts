/* A link of a knowledge table that names items of one other document (Peter, 2026-12-16): its target and how many
   items a cell holds, the cells that hold one item or any number, and the file and the agent that read and write
   them. A link without a target names items of the project, as it did. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { KnowledgeTableDocument } from '../document';
import * as on from '../client/operations';
import { valueOf } from '../client/query';
import { readTable, writeTable } from '../disk/disk';
import { agent } from '../service/agent/agent';

const OWN = 'cj8pkwig2c0z648oyjl1ljawa';
const MAP = 'm1ndm4pd0cum3ntid00000000';
const table = (): KnowledgeTableDocument => ({
  properties: [{ id: 'name', name: 'Name', type: 'text', title: true }],
  views: [{ id: 'all', name: 'All' }],
  rows: [{ id: 'a', cells: [{ property: 'name', text: 'A' }] }, { id: 'b' }],
});

test('a link names items of one other document, never of this table, and holds one item or any number', () => {
  const doc = table();
  assert.equal(on.createLink(doc, 'Ideas', { target: OWN }, OWN).refused, on.LINK_ITSELF);
  const made = on.createLink(doc, 'Ideas', { target: MAP, limit: 'any' }, OWN).made!;
  const ideas = () => doc.properties.find(one => one.id === made)!;
  assert.equal(ideas().target, MAP);
  assert.equal(ideas().limit, 'any');
  on.addItem(doc, ['a'], made, 'n1');
  on.addItem(doc, ['a'], made, '@r.0.2');
  on.addItem(doc, ['a'], made, 'n1');
  assert.deepEqual(valueOf(doc.rows[0]!, ideas()), ['n1', '@r.0.2']);
  assert.deepEqual(doc.rows[0]!.cells![1], { property: made, items: [{ item: 'n1' }, { item: '@r.0.2' }] });
  on.removeItem(doc, ['a'], made, 'n1');
  assert.deepEqual(valueOf(doc.rows[0]!, ideas()), ['@r.0.2']);
  /* one item, as a link held before: a pick takes the place of what it held */
  assert.equal(on.setLinkLimit(doc, made, undefined).refused, undefined);
  assert.equal(ideas().limit, undefined);
  on.addItem(doc, ['b'], made, 'n1');
  on.addItem(doc, ['b'], made, 'n2');
  assert.deepEqual(doc.rows[1]!.cells, [{ property: made, item: 'n2' }]);
  on.removeItem(doc, ['b'], made, 'n2');
  assert.equal(doc.rows[1]!.cells, undefined);
  assert.equal(on.setLinkTarget(doc, made, OWN, OWN).refused, on.LINK_ITSELF);
  assert.equal(on.setLinkTarget(doc, made, undefined, OWN).refused, undefined);
  assert.equal(ideas().target, undefined);
  /* a relation is not a link */
  assert.equal(on.setLinkLimit(doc, 'name', 'any').refused, on.OTHER_TYPE);
});

test('the file keeps a link to a document and the items of its cells, and reads a cell of one item as before', () => {
  const doc = table();
  const made = on.createLink(doc, 'Ideas', { target: MAP }, OWN).made!;
  doc.properties.push({ id: 'many', name: 'Many', type: 'link', target: MAP, limit: 'any' });
  on.addItem(doc, ['a'], made, 'n1');
  on.addItem(doc, ['a'], 'many', 'n1');
  on.addItem(doc, ['a'], 'many', '@r.0');
  const base = readTable(
    `id: ${OWN}\nname: "Risks"\nkind: adp/knowledge-designer@0.0.1\nproperties:\n  - { id: name, name: "Name", type: text, title: true }\nviews:\n  - { id: all, name: "All" }\n`,
  );
  assert.ok(!('error' in base));
  const text = writeTable(base.identity, doc);
  assert.match(text, /\{ property: many, items: \[\{ item: n1 \}, \{ item: "@r\.0" \}\] \}/);
  assert.match(text, /type: link, target: m1ndm4pd0cum3ntid00000000 \}/);
  assert.match(text, /type: link, target: m1ndm4pd0cum3ntid00000000, limit: any/);
  const read = readTable(text);
  assert.ok(!('error' in read));
  assert.deepEqual(read.table, doc);
});

test('the agent adds a link to a document and fills its cells by the keys of the items', () => {
  const source = `id: ${OWN}\nname: "Risks"\nkind: adp/knowledge-designer@0.0.1\nproperties:\n  - { id: name, name: "Name", type: text, title: true }\nviews:\n  - { id: all, name: "All" }\n`;
  const run = (doc: ReturnType<typeof agent.read>, name: string, args: Record<string, unknown>) =>
    agent.functions.find(fn => fn.name === name)!.run(doc, args);
  let doc = agent.read(source);
  assert.throws(() => run(doc, 'add_property', { name: 'Self', type: 'link', target: OWN }), /another document/);
  doc = run(doc, 'add_property', { name: 'Ideas', type: 'link', target: MAP, holds: 'any' }).document!;
  doc = run(doc, 'add_row', { title: 'A' }).document!;
  doc = run(doc, 'set_cell', { rows: ['A'], property: 'Ideas', values: ['n1', 'n2'] }).document!;
  assert.match(agent.describe(doc), /items of the document of item m1ndm4pd0cum3ntid00000000 .*, holds any number/);
  doc = run(doc, 'remove_item_from_cell', { rows: ['A'], property: 'Ideas', value: 'n1' }).document!;
  const ideas = doc.table.properties.find(one => one.name === 'Ideas')!;
  assert.deepEqual(valueOf(doc.table.rows[0]!, ideas), ['n2']);
  assert.throws(
    () => run(doc, 'add_property', { name: 'Odd', type: 'text', holds: 'one' }),
    /Only a relation or a link/,
  );
});

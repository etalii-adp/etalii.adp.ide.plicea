/* How the agent a person set shows a knowledge table (service/agent/views.ts): the filter, the sorts, the groups and the
   columns of a view, the views themselves, and the order of rows, properties and options. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { agent } from '../service/agent/agent';
import { nth } from '../../../../../core/platform/present';
import { titleOf } from '../client/query/values';
import { rowsIn } from '../client/query/rows';

const SOURCE = `id: cj8pkwig2c0z648oyjl1ljawa
name: "Risks"
kind: adp/knowledge-designer@0.0.1
properties:
  - { id: name, name: "Name", type: text, title: true }
views:
  - { id: all, name: "All risks" }
`;
type Doc = ReturnType<typeof agent.read>;
const call = (doc: Doc, name: string, args: Record<string, unknown>) => {
  const one = agent.functions.find(fn => fn.name === name);
  assert.ok(one, name);
  return one.run(doc, args);
};
const run = (doc: Doc, name: string, args: Record<string, unknown>): Doc => {
  const { document } = call(doc, name, args);
  assert.ok(document, name);
  /* what is written reads back the same */
  assert.deepEqual(agent.read(agent.write(document)).table, document.table, name);
  return document;
};
const table = (): Doc => {
  let doc = agent.read(SOURCE);
  doc = run(doc, 'add_property', { name: 'Severity', type: 'selection', options: ['High', 'Low'] });
  doc = run(doc, 'add_property', { name: 'Tags', type: 'multipleSelection', options: ['Field', 'Office'] });
  doc = run(doc, 'add_property', { name: 'Cost', type: 'number' });
  doc = run(doc, 'add_property', { name: 'Due', type: 'date' });
  doc = run(doc, 'add_property', { name: 'Under', type: 'relation' });
  return run(doc, 'import_rows', {
    columns: ['Name', 'Severity', 'Tags', 'Cost', 'Due'],
    rows: [
      ['Meters', 'High', 'Field', '5', '2026-03-01'],
      ['Tariff', 'Low', 'Office', '9', '2027-02-01'],
      ['Outage', 'High', 'Field; Office', '7', '2026-12-01'],
    ],
  });
};
const shows = ({ table: of }: Doc, at = 0): string[] => rowsIn(of, of.views[at]).map(row => titleOf(of, row));

test('a view is filtered by conditions of every kind, nested in groups, and shows every row again', () => {
  const start = table();
  const filtered = (conditions: unknown[], match?: string): string[] =>
    shows(run(start, 'set_view_filter', { conditions, ...(match ? { match } : {}) }));
  const cost = { property: 'Cost', operator: 'at-least', value: '7' };
  const high = { property: 'severity', operator: 'is', value: 'High' };
  assert.deepEqual(filtered([cost, high]), ['Outage']);
  assert.deepEqual(filtered([cost, high], 'any'), ['Meters', 'Tariff', 'Outage']);
  assert.deepEqual(filtered([{ property: 'Tags', operator: 'contains', value: 'Office' }]), ['Tariff', 'Outage']);
  assert.deepEqual(filtered([{ property: 'Due', operator: 'is-before', value: '2026-06-01' }]), ['Meters']);
  assert.deepEqual(filtered([{ property: 'Name', operator: 'starts-with', value: 'ta' }]), ['Tariff']);
  assert.deepEqual(filtered([{ property: 'Under', operator: 'is-not-empty' }]), []);
  assert.deepEqual(filtered([high, { match: 'any', conditions: [cost, { match: 'all', conditions: [high] }] }]), [
    'Meters',
    'Outage',
  ]);
  const done = call(start, 'set_view_filter', { conditions: [cost, high] });
  assert.match(done.said, /shows rows where "Cost" at-least 7 and "Severity" is High/);
  assert.ok(done.document);
  assert.equal(nth(run(done.document, 'set_view_filter', { conditions: [] }).table.views, 0).filter, undefined);
});

test('a condition that does not suit its property is refused, and makes no option', () => {
  const start = table();
  const refused = (condition: Record<string, unknown>, says: RegExp): void => {
    assert.throws(() => call(start, 'set_view_filter', { conditions: [condition] }), says);
  };
  refused({ property: 'Severity', operator: 'contains', value: 'High' }, /selection, which compares with: is, is-not/);
  refused({ property: 'Severity', operator: 'is', value: 'Medium' }, /No option of Severity is called "Medium"/);
  refused({ property: 'Cost', operator: 'equals', value: 'much' }, /not a number/);
  refused({ property: 'Cost', operator: 'equals' }, /needs a value/);
  refused({ property: 'Cost', operator: 'is-empty', value: '1' }, /leave value out/);
  refused({ property: 'Due', operator: 'is', value: 'soon' }, /not a date/);
  refused({ property: 'Cost', operator: 'is-empty', conditions: [] }, /not both/);
});

test('a view is sorted by several properties, and rows are moved where it is not', () => {
  let doc = table();
  doc = run(doc, 'set_view_sorts', {
    sorts: [{ property: 'Severity' }, { property: 'Cost', direction: 'descending' }],
  });
  assert.deepEqual(shows(doc), ['Outage', 'Meters', 'Tariff']);
  assert.throws(() => call(doc, 'move_rows', { rows: ['Tariff'], after: '' }), /sort of the view/);
  doc = run(doc, 'set_view_sorts', { sorts: [] });
  doc = run(doc, 'move_rows', { rows: ['Outage', 'Tariff'], after: '' });
  assert.deepEqual(shows(doc), ['Outage', 'Tariff', 'Meters']);
  doc = run(doc, 'move_rows', { rows: ['Outage'], after: 'Meters' });
  assert.deepEqual(shows(doc), ['Tariff', 'Meters', 'Outage']);
  assert.throws(() => call(doc, 'move_rows', { rows: ['Outage'], after: 'Outage' }), /after itself/);
});

test('a view is grouped, its groups ordered, hidden and folded, and its rows nested', () => {
  let doc = table();
  doc = run(doc, 'set_view_grouping', {
    property: 'Severity',
    order: ['Low', 'High'],
    hidden: ['none'],
    folded: ['high'],
    hide_empty: true,
  });
  assert.match(
    agent.describe(doc),
    /grouped by "Severity"; hides empty groups; groups in the order "Low", "High"; hides the groups "none"; folds "High"/,
  );
  doc = run(doc, 'set_view_grouping', { folded: [] });
  assert.equal(nth(doc.table.views, 0).collapsed, undefined);
  assert.equal(nth(doc.table.views, 0).groupOrder?.length, 2);
  assert.throws(() => call(doc, 'set_view_grouping', { hidden: ['Medium'] }), /No group is called "Medium"/);
  assert.throws(() => call(doc, 'set_view_grouping', { property: 'Cost' }), /no view is grouped by/);
  doc = run(doc, 'set_view_grouping', { property: '' });
  assert.equal(nth(doc.table.views, 0).groupBy, undefined);
  assert.throws(() => call(doc, 'set_view_grouping', { folded: ['High'] }), /is not grouped/);
  doc = run(doc, 'set_parent_relation', { property: 'Under' });
  doc = run(doc, 'set_cell', { rows: ['Outage'], property: 'Under', value: 'Meters' });
  doc = run(doc, 'set_view_grouping', { property: 'Under', folded: ['Meters'] });
  assert.match(agent.describe(doc), /grouped by "Under"; folds "Meters"/);
});

test('columns of a view are hidden, sized, wrapped, calculated, moved and frozen', () => {
  let doc = table();
  doc = run(doc, 'set_view_columns', { properties: ['Due', 'Tags'], visible: false });
  doc = run(doc, 'set_view_columns', { properties: ['Cost'], width: 90, wrap: true, calculate: 'sum' });
  doc = run(doc, 'move_column', { property: 'Cost', after: 'Name' });
  doc = run(doc, 'freeze_columns', { property: 'Cost' });
  const said = agent.describe(doc);
  assert.match(said, /columns "Name", "Cost", "Severity", "Under"; hides "Tags", "Due"/);
  assert.match(said, /"Cost" 90 wide and wrapped and calculates sum; frozen up to "Cost"/);
  assert.throws(() => call(doc, 'set_view_columns', { properties: ['Name'], visible: false }), /always there/);
  assert.throws(
    () => call(doc, 'set_view_columns', { properties: ['Name'], calculate: 'sum' }),
    /it calculates count-all/,
  );
  doc = run(doc, 'set_view_columns', { properties: ['Cost', 'Due', 'Tags'], reset: true });
  doc = run(doc, 'freeze_columns', { property: '' });
  assert.match(agent.describe(doc), /columns "Name", "Severity", "Tags", "Cost", "Due", "Under"\n/);
});

test('views are copied, moved, opened and taken away, but the last one', () => {
  let doc = table();
  doc = run(doc, 'set_view_sorts', { sorts: [{ property: 'Cost' }] });
  doc = run(doc, 'duplicate_view', { view: 'All risks' });
  assert.deepEqual(nth(doc.table.views, 1).sorts, nth(doc.table.views, 0).sorts);
  doc = run(doc, 'open_view', { view: 'All risks copy' });
  doc = run(doc, 'move_view', { view: 'All risks', after: 'All risks copy' });
  assert.deepEqual(
    doc.table.views.map(view => view.name),
    ['All risks copy', 'All risks'],
  );
  /* a function without a view is on the one the table was left in */
  assert.match(call(doc, 'set_view_sorts', { sorts: [] }).said, /The view "All risks copy"/);
  doc = run(doc, 'remove_view', { view: 'All risks copy' });
  assert.throws(() => call(doc, 'remove_view', { view: 'All risks' }), /at least one view/);
});

test('properties are moved and copied, and options renamed, recoloured and moved', () => {
  let doc = table();
  doc = run(doc, 'move_property', { property: 'Cost', after: 'Name' });
  doc = run(doc, 'duplicate_property', { property: 'Severity' });
  assert.deepEqual(
    doc.table.properties.map(one => one.name),
    ['Name', 'Cost', 'Severity', 'Severity 2', 'Tags', 'Due', 'Under'],
  );
  const done = call(doc, 'change_option', {
    property: 'Severity',
    option: 'Low',
    name: 'Slight',
    colour: 'green',
    after: '',
  });
  assert.equal(done.said, 'The options of Severity are: "Slight" (green), "High" (default).');
  assert.throws(() => call(doc, 'change_option', { property: 'Severity', option: 'Low', name: 'High' }), /Another/);
});

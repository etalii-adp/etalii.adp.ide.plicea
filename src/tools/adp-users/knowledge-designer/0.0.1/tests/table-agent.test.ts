/* What the knowledge table offers the agent a person set (service/agent/agent.ts; an experiment): the table in words,
   and the functions that add properties, options and rows and fill their cells, each answering a new document and
   leaving the one it was given as it was. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { agent } from '../service/agent/agent';
import { present } from '../../../../../core/platform/present';

const SOURCE = `id: cj8pkwig2c0z648oyjl1ljawa
name: "Risks"
kind: adp/knowledge-designer@0.0.1
properties:
  - { id: name, name: "Name", type: text, title: true }
views:
  - { id: all, name: "All risks" }
`;
type Doc = ReturnType<typeof agent.read>;
const run = (doc: Doc, name: string, args: Record<string, unknown>) => {
  const one = agent.functions.find(fn => fn.name === name);
  assert.ok(one, name);
  return one.run(doc, args);
};

test('the agent builds a table: properties with options, rows by their titles, and cells of every kind', () => {
  const start = agent.read(SOURCE);
  const before = structuredClone(start);
  let doc = present(
    run(start, 'add_property', { name: 'Severity', type: 'selection', options: ['High', 'Low'] }).document,
    "run(start, 'add_property', { name: 'Severity', type: 'sel...",
  );
  assert.deepEqual(start, before, 'the document it was given stays as it was');
  doc = present(
    run(doc, 'add_property', { name: 'Chance', type: 'number' }).document,
    "run(doc, 'add_property', { name: 'Chance', type: 'number'...",
  );
  doc = present(
    run(doc, 'add_property', { name: 'Handled', type: 'checkbox' }).document,
    "run(doc, 'add_property', { name: 'Handled', type: 'checkb...",
  );
  doc = present(
    run(doc, 'add_property', { name: 'Blocks', type: 'relation' }).document,
    "run(doc, 'add_property', { name: 'Blocks', type: 'relatio...",
  );
  doc = present(
    run(doc, 'add_row', { title: 'No tariff' }).document,
    "run(doc, 'add_row', { title: 'No tariff' }).document",
  );
  const added = run(doc, 'add_row', { title: 'Late meters' });
  assert.match(added.said, /^Added the row "Late meters" \(id [0-9a-z]{25}\)\.$/);
  doc = present(added.document, 'added.document');
  doc = present(
    run(doc, 'set_cell', { rows: ['no tariff'], property: 'Severity', value: 'High' }).document,
    "run(doc, 'set_cell', { rows: ['no tariff'], property: 'Se...",
  );
  /* an option that is not there yet is made */
  const medium = run(doc, 'set_cell', { rows: ['Late meters'], property: 'severity', value: 'Medium' });
  assert.equal(medium.said, 'Severity of "Late meters" is Medium.');
  doc = present(medium.document, 'medium.document');
  doc = present(
    run(doc, 'set_cell', { rows: ['No tariff', 'Late meters'], property: 'Chance', value: '2' }).document,
    "run(doc, 'set_cell', { rows: ['No tariff', 'Late meters']...",
  );
  doc = present(
    run(doc, 'set_cell', { rows: ['No tariff'], property: 'Handled', value: 'yes' }).document,
    "run(doc, 'set_cell', { rows: ['No tariff'], property: 'Ha...",
  );
  doc = present(
    run(doc, 'set_cell', { rows: ['Late meters'], property: 'Blocks', values: ['No tariff'] }).document,
    "run(doc, 'set_cell', { rows: ['Late meters'], property: '...",
  );

  const described = agent.describe(doc);
  assert.match(
    described,
    /- "Severity" \(id [0-9a-z]{25}\), selection; options: "High" \(default\), "Low" \(default\), "Medium" \(default\)/,
  );
  assert.match(described, /- "No tariff" \(id [0-9a-z]{25}\): Severity: High; Chance: 2; Handled: yes/);
  assert.match(described, /- "Late meters" \(id [0-9a-z]{25}\): Severity: Medium; Chance: 2; Blocks: No tariff/);
  /* written as the tool writes it, and read back the same */
  assert.deepEqual(agent.read(agent.write(doc)), doc);
});

test('what cannot be done is said in words, and changes nothing', () => {
  const doc = agent.read(SOURCE);
  assert.throws(
    () => run(doc, 'set_cell', { rows: ['Nope'], property: 'Name', value: 'x' }),
    /No row is called "Nope"/,
  );
  const withNumber = present(
    run(doc, 'add_property', { name: 'Chance', type: 'number' }).document,
    "run(doc, 'add_property', { name: 'Chance', type: 'number'...",
  );
  const row = present(
    run(withNumber, 'add_row', { title: 'A' }).document,
    "run(withNumber, 'add_row', { title: 'A' }).document",
  );
  assert.throws(
    () => run(row, 'set_cell', { rows: ['A'], property: 'Chance', value: 'many' }),
    /"many" is not a number/,
  );
  assert.throws(
    () => run(row, 'remove_property', { property: 'Colour' }),
    /No property is called "Colour"\. The properties are: "Name", "Chance"\./,
  );
  const removed = run(row, 'remove_rows', { rows: ['A'] });
  assert.equal(present(removed.document, 'removed.document').table.rows.length, 0);
});

test('the agent imports rows as a table of texts in one change, refusing a row that is wrong alone and leaving no trace of it', () => {
  let doc = agent.read(SOURCE);
  doc = present(
    run(doc, 'add_property', { name: 'Severity', type: 'selection', options: ['High', 'Low'] }).document,
    "run(doc, 'add_property', { name: 'Severity', type: 'selec...",
  );
  doc = present(
    run(doc, 'add_property', { name: 'Chance', type: 'number' }).document,
    "run(doc, 'add_property', { name: 'Chance', type: 'number'...",
  );
  const before = structuredClone(doc);
  const done = run(doc, 'import_rows', {
    columns: ['Name', 'Severity', 'Chance', 'Tags'],
    rows: [
      ['Flood', 'High', '0.1', 'Water; Weather'],
      ['Fire', 'Medium', 'often', 'Heat'],
      ['Drought', '', 3, ''],
    ],
    add_properties: true,
  });
  assert.deepEqual(doc, before, 'the document it was given stays as it was');
  const table = present(done.document, 'done.document').table;
  const described = agent.describe(present(done.document, 'done.document'));
  assert.match(described, /- "Flood" \(id [^)]+\): Severity: High; Chance: 0\.1; Tags: Water/);
  assert.match(described, /- "Drought" \(id [^)]+\): Chance: 3/);
  assert.equal(table.rows.length, 2);
  assert.deepEqual(
    present(
      present(
        table.properties.find(one => one.name === 'Severity'),
        "table.properties.find(one => one.name === 'Severity')",
      ).options,
      "present(table.properties.find(one => one.name === 'Severi...",
    ).map(one => one.name),
    ['High', 'Low'],
    'the option a refused row would have made is not there',
  );
  assert.match(done.said, /^Imported 2 rows, and added the text property "Tags"\./);
  assert.match(done.said, /2: Chance: "often" is not a number/);
  assert.throws(() => run(doc, 'import_rows', { columns: ['Nope'], rows: [['x']] }), /No property is called "Nope"/);
});

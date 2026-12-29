/* What the organization structure offers the agent (service/agent/agent.ts): the chart in words, as the hierarchy it is,
   and the functions that add, import, change, move and take away its units and lines, each answering a new document,
   leaving the one it was given as it was, and refusing what the tool refuses before anything changes. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { agent } from '../service/agent/agent';
import type { OrgDocument } from '../document';
import { findingsOf } from '../format/folds-lines-and-findings';
import { unitOf } from '../format/operations';
import { userTools } from '../../../../../core/loader/set';
import { nth, present } from '../../../../../core/platform/present';

const READS = userTools().reads;
const run = (doc: OrgDocument, name: string, args: Record<string, unknown>) => {
  const one = agent.functions.find(fn => fn.name === name);
  assert.ok(one, name);
  return one.run(doc, args);
};
const START: OrgDocument = {
  units: [
    { id: 'acme', name: 'Acme', type: 'organization', lead: 'Ada' },
    { id: 'eng', name: 'Engineering', type: 'department', parent: 'acme' },
  ],
  lines: [],
};

test('every function says what it does, and the agent reads a chart as its hierarchy', () => {
  for (const one of agent.functions) {
    assert.ok(one.meta?.title, one.name);
  }
  const described = agent.describe(START);
  assert.match(
    described,
    /- "Acme" \(id acme, organization, led by "Ada"\)\n {2}- "Engineering" \(id eng, department\)/,
  );
  assert.deepEqual(agent.read(''), { units: [], lines: [] });
  assert.throws(() => agent.read('{"elements":[]}'), /has units/);
});

test('the agent adds a unit under another, and the chart it was given stays', () => {
  const before = structuredClone(START);
  const done = run(before, 'add_unit', { name: 'Grace', type: 'person', under: 'Engineering', role: 'Engineer' });
  assert.deepEqual(before, START);
  const doc = present(done.document, 'done.document');
  const grace = nth(doc.units, unitOf(doc, nth(doc.units, 2).id));
  assert.deepEqual([grace.name, grace.type, grace.parent, grace.role], ['Grace', 'person', 'eng', 'Engineer']);
  assert.equal(present(READS['knowledge-org-structure'], "READS['knowledge-org-structure']")(doc), undefined);
  assert.throws(() => run(START, 'add_unit', { name: 'X', type: 'boss' }), /type is one of/);
  assert.throws(() => run(START, 'add_unit', { name: 'X', type: 'team', under: 'Nobody' }), /No unit is called/);
});

test('the agent imports a whole organization in one call, a unit naming one later in the list', () => {
  const done = run(START, 'import_units', {
    units: [
      { name: 'Ana', type: 'person', under: 'web' },
      { name: 'Web team', type: 'team', key: 'web', under: 'Engineering' },
      { name: 'Board', type: 'committee' },
      { name: 'Odd', type: 'nothing' },
    ],
  });
  const doc = present(done.document, 'done.document');
  assert.match(done.said, /Imported 3 units\..*4: type is one of/);
  const web = present(
    doc.units.find(unit => unit.name === 'Web team'),
    "doc.units.find(unit => unit.name === 'Web team')",
  );
  assert.equal(web.parent, 'eng');
  assert.equal(
    present(
      doc.units.find(unit => unit.name === 'Ana'),
      "doc.units.find(unit => unit.name === 'Ana')",
    ).parent,
    web.id,
  );
  assert.equal(
    present(
      doc.units.find(unit => unit.name === 'Board'),
      "doc.units.find(unit => unit.name === 'Board')",
    ).parent,
    undefined,
  );
  assert.deepEqual(findingsOf(doc), []);
});

test('the agent changes, moves and takes away units, and draws, changes and takes away lines', () => {
  let doc = present(
    run(START, 'add_unit', { name: 'Ops', type: 'department', under: 'acme' }).document,
    "run(START, 'add_unit', { name: 'Ops', type: 'department',...",
  );
  doc = present(
    run(doc, 'change_unit', { unit: 'Ops', name: 'Operations', lead: 'Bo', folded: false }).document,
    "run(doc, 'change_unit', { unit: 'Ops', name: 'Operations'...",
  );
  assert.equal(nth(doc.units, 2).lead, 'Bo');
  doc = present(
    run(doc, 'move_unit', { unit: 'Operations', place: 0 }).document,
    "run(doc, 'move_unit', { unit: 'Operations', place: 0 }).d...",
  );
  assert.deepEqual(
    doc.units.filter(unit => unit.parent === 'acme').map(unit => unit.name),
    ['Operations', 'Engineering'],
  );
  assert.throws(() => run(doc, 'move_unit', { unit: 'acme', under: 'eng' }), /belongs to it/);
  doc = present(
    run(doc, 'move_unit', { unit: 'Operations', under: '' }).document,
    "run(doc, 'move_unit', { unit: 'Operations', under: '' })....",
  );
  assert.equal(
    present(
      doc.units.find(unit => unit.name === 'Operations'),
      "doc.units.find(unit => unit.name === 'Operations')",
    ).parent,
    undefined,
  );
  doc = present(
    run(doc, 'add_line', { from: 'Operations', to: 'Engineering', type: 'works-with', label: 'on call' }).document,
    "run(doc, 'add_line', { from: 'Operations', to: 'Engineeri...",
  );
  assert.throws(() => run(doc, 'add_line', { from: 'Operations', to: 'Engineering', type: 'works-with' }), /already/);
  doc = present(
    run(doc, 'change_line', { from: 'Operations', to: 'Engineering', type: 'dotted', turned: true }).document,
    "run(doc, 'change_line', { from: 'Operations', to: 'Engine...",
  );
  assert.deepEqual(
    [nth(doc.lines, 0).type, nth(doc.units, unitOf(doc, nth(doc.lines, 0).from)).name],
    ['dotted', 'Engineering'],
  );
  doc = present(
    run(doc, 'remove_unit', { unit: 'acme', keep_units_under: true }).document,
    "run(doc, 'remove_unit', { unit: 'acme', keep_units_under:...",
  );
  assert.equal(
    present(
      doc.units.find(unit => unit.id === 'eng'),
      "doc.units.find(unit => unit.id === 'eng')",
    ).parent,
    undefined,
  );
  doc = present(
    run(doc, 'remove_line', { line: nth(doc.lines, 0).id }).document,
    "run(doc, 'remove_line', { line: doc.lines[0].id }).document",
  );
  assert.deepEqual(doc.lines, []);
});

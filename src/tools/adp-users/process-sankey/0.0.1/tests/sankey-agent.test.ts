/* What the Sankey diagram offers the agent (service/agent/agent.ts): the diagram in words, column by column, and the
   functions that add, import, change, move and take away its nodes and flows, each answering a new document, leaving
   the one it was given as it was, and refusing what the tool refuses before anything changes. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { agent } from '../service/agent/agent';
import type { SankeyDocument } from '../document';
import { findingsOf } from '../client/operations';
import { laidOut } from '../client/layout';
import { userTools } from '../../../../../core/loader/set';

const READS = userTools().reads;
const run = (doc: SankeyDocument, name: string, args: Record<string, unknown>) => {
  const one = agent.functions.find(fn => fn.name === name);
  assert.ok(one, name);
  return one.run(doc, args);
};
const START: SankeyDocument = {
  sankey: 1,
  format: '€{value}k',
  nodes: [
    { id: 'income', name: 'Income' },
    { id: 'tax', name: 'Tax' },
    { id: 'net', name: 'Net income' },
  ],
  flows: [
    { id: 'f1', from: 'income', to: 'tax', value: 20 },
    { id: 'f2', from: 'income', to: 'net', value: 60 },
  ],
};

test('every function says what it does, and the agent reads a diagram column by column', () => {
  for (const one of agent.functions) {
    assert.ok(one.meta?.title, one.name);
  }
  const described = agent.describe(START);
  assert.match(described, /Column 1:\n- "Income" \(id income, €80k\)\nColumn 2:\n- "Tax" \(id tax, €20k\)/);
  assert.match(described, /- "Income" to "Net income": €60k \(flow f2\)/);
  assert.deepEqual(agent.read(''), { sankey: 1, nodes: [], flows: [] });
  assert.throws(() => agent.read('{"elements":[]}'));
  assert.deepEqual(agent.read(agent.write(START)), START);
});

test('the agent adds a node and a flow to it, and the diagram it was given stays', () => {
  const before = structuredClone(START);
  let doc = run(before, 'add_node', { name: 'Rent', color: 'blue', note: 'monthly' }).document!;
  assert.deepEqual(before, START);
  assert.deepEqual([doc.nodes[3].name, doc.nodes[3].color, doc.nodes[3].note], ['Rent', 'blue', 'monthly']);
  doc = run(doc, 'add_flow', { from: 'Net income', to: 'Rent', value: 25, description: 'the flat' }).document!;
  assert.deepEqual([doc.flows[2].from, doc.flows[2].to, doc.flows[2].value], ['net', doc.nodes[3].id, 25]);
  assert.equal(READS.sankey(doc), undefined);
  assert.throws(() => run(doc, 'add_flow', { from: 'Net income', to: 'Rent', value: 1 }));
  assert.throws(() => run(doc, 'add_flow', { from: 'Rent', to: 'Nobody', value: 1 }));
  assert.throws(() => run(doc, 'add_flow', { from: 'Tax', to: 'Rent', value: -1 }));
  assert.throws(() => run(doc, 'add_node', { name: 'X', color: 'mauve' }));
});

test('the agent imports a whole diagram in one call, a flow naming a node of the list, of the diagram or a new one', () => {
  const done = run(START, 'import_flows', {
    nodes: [{ name: 'Housing', key: 'h', color: 'teal' }],
    flows: [
      { from: 'Net income', to: 'h', value: 25 },
      { from: 'Net income', to: 'Food', value: 15 },
      { from: 'Net income', to: 'h', value: 1 },
      { from: 'h', to: 'h', value: 1 },
    ],
  });
  const doc = done.document!;
  assert.match(done.said, /Imported 2 nodes and 2 flows\./);
  assert.match(done.said, /flow 3: .*flow 4: /);
  assert.deepEqual(
    doc.nodes.map(node => node.name),
    ['Income', 'Tax', 'Net income', 'Housing', 'Food'],
  );
  assert.equal(doc.flows.length, 4);
  assert.deepEqual(findingsOf(doc), []);
  assert.throws(() => run(START, 'import_flows', {}), /Give nodes, flows or both/);
});

test('the agent changes, moves and takes away nodes and flows, and changes and arranges the diagram', () => {
  let doc = run(START, 'change_node', { node: 'Tax', name: 'Taxes', column: 3, description: 'to the state' }).document!;
  assert.deepEqual([doc.nodes[1].name, doc.nodes[1].column], ['Taxes', 3]);
  doc = run(doc, 'move_node', { node: 'Taxes', column: 0 }).document!;
  assert.equal(doc.nodes[1].column, undefined);
  doc = run(doc, 'move_node', { node: 'Net income', place: 0 }).document!;
  assert.deepEqual(
    laidOut(doc).columns[1].map(at => doc.nodes[at].id),
    ['net', 'tax'],
  );
  doc = run(doc, 'change_flow', { flow: 'f1', value: 22, step: 2, color: 'red' }).document!;
  assert.deepEqual([doc.flows[0].value, doc.flows[0].step, doc.flows[0].color], [22, 2, 'red']);
  doc = run(doc, 'change_flow', { from: 'Income', to: 'Net income', color: '' }).document!;
  assert.throws(() => run(doc, 'change_flow', { flow: 'f1', new_to: 'Net income' }));
  assert.throws(() => run(doc, 'change_flow', { flow: 'f1' }), /Say what to change/);
  doc = run(doc, 'change_diagram', { format: '{value} EUR', flow_color: 'source', thickness: 2 }).document!;
  assert.deepEqual([doc.format, doc['flow-color'], doc.thickness], ['{value} EUR', 'source', 2]);
  assert.throws(() => run(doc, 'change_diagram', { thickness: 100 }), /thickness is a number/);
  assert.throws(() => run(doc, 'arrange_diagram', {}));
  doc = run(doc, 'remove_flow', { from: 'Income', to: 'Taxes' }).document!;
  assert.deepEqual(
    doc.flows.map(flow => flow.id),
    ['f2'],
  );
  const gone = run(doc, 'remove_node', { node: 'net' });
  assert.match(gone.said, /with its flow/);
  assert.deepEqual([gone.document!.nodes.length, gone.document!.flows.length], [2, 0]);
});

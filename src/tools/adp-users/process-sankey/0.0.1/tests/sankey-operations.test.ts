/* What a person does to a Sankey diagram (format/operations.ts) and how it is drawn (client/layout.ts): a node's column
   follows from its flows, its bar is as tall as what flows through it, a new flow carries what its node still has to
   pass on, and what the diagram refuses or reports is said in the words of the standalone host's Sankey diagram. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { SankeyDocument } from '../document';
import { crossingsOf } from '../format/arranging/arranged-order';
import { GEOMETRY } from '../format/arranging/geometry';
import { laidOut } from '../format/arranging/layout';
import {
  addFlow,
  addNode,
  defaultStep,
  formatted,
  moveAmong,
  nodeOf,
  remainderOf,
  removeElements,
  stepValue,
  whyNotArrange,
  whyNotFlow,
  whyNotLess,
} from '../format/operations';
import {
  arrange,
  elementsOf,
  findingsOf,
  relabel,
  scaleThickness,
  whyNotThicker,
} from '../format/arranging/thickness-and-findings';
import { newEmptyFile, newExampleFile } from '../disk/starter';
import { userTools } from '../../../../../core/loader/set';
import { leading, nth, present } from '../../../../../core/platform/present';

const READS = userTools().reads;
const budget = (): SankeyDocument => ({
  sankey: 1,
  format: '€{value}k',
  nodes: [
    { id: 'income', name: 'Income' },
    { id: 'tax', name: 'Tax', color: 'red' },
    { id: 'net', name: 'Net income' },
    { id: 'rent', name: 'Rent' },
    { id: 'food', name: 'Food' },
  ],
  flows: [
    { id: 'f1', from: 'income', to: 'tax', value: 20 },
    { id: 'f2', from: 'income', to: 'net', value: 60 },
    { id: 'f3', from: 'net', to: 'rent', value: 25 },
    { id: 'f4', from: 'net', to: 'food', value: 15 },
  ],
});

test('a node is drawn one column right of what flows into it, as tall as what flows through it', () => {
  const doc = budget();
  const laid = laidOut(doc);
  assert.deepEqual(laid.columns, [[0], [1, 2], [3, 4]]);
  const [income, tax, net] = leading(
    [0, 1, 2].map(at => present(laid.byNode.get(at), 'laid.byNode.get(at)')),
    3,
  );
  assert.equal(income.value, 80);
  assert.equal(net.value, 60);
  assert.equal(Math.round(income.height), GEOMETRY.base);
  assert.ok(Math.abs(tax.height / income.height - 0.25) < 0.001);
  assert.equal(net.x - income.x, GEOMETRY.pitch);
  assert.equal(laid.bands.length, 4);
  assert.ok(laid.bands.every(band => !band.backward && band.d.startsWith('M')));
  nth(doc.nodes, 1).column = 3;
  assert.deepEqual(laidOut(doc).columns, [[0], [2], [1, 3, 4]]);
  assert.equal(formatted(doc.format, 80), '€80k');
});

test('the starters are a diagram with nothing wrong and an empty one, and both read as Sankey diagrams', () => {
  const example = newExampleFile('Income statement');
  assert.deepEqual(findingsOf(example), []);
  assert.ok(example.nodes.length > 3 && example.flows.length > 3);
  assert.equal(present(READS['process-sankey'], "READS['process-sankey']")(example), undefined);
  const empty = newEmptyFile();
  assert.deepEqual([empty.nodes, empty.flows], [[], []]);
  assert.equal(present(READS['process-sankey'], "READS['process-sankey']")(empty), undefined);
  assert.ok(present(READS['process-sankey'], "READS['process-sankey']")({ nodes: [], flows: [] }));
});

test('a new flow carries what its node has still to pass on, and a flow that cannot be is refused with why', () => {
  const doc = budget();
  assert.equal(remainderOf(doc, 'net'), 20);
  const node = addNode(doc, 'Savings');
  assert.deepEqual(elementsOf(doc).at(-5), node);
  const savings = Number(node.slice(2));
  const flow = addFlow(doc, nodeOf(doc, 'net'), savings);
  assert.equal(nth(doc.flows, Number(flow.slice(2))).value, 20);
  assert.equal(remainderOf(doc, 'net'), 1);
  assert.ok(whyNotFlow(doc, 'net', 'net'));
  assert.ok(whyNotFlow(doc, 'net', nth(doc.nodes, savings).id));
  assert.ok(whyNotFlow(doc, 'net', 'nowhere'));
  assert.equal(whyNotFlow(doc, 'tax', 'food'), null);
  assert.deepEqual(findingsOf(doc), []);
});

test('a value steps by a tenth of its order of magnitude and never under nothing', () => {
  assert.deepEqual([defaultStep(60), defaultStep(250), defaultStep(0.5), defaultStep(undefined)], [1, 10, 0.1, 0.1]);
  const doc = budget();
  stepValue(doc, 1, 2);
  assert.equal(nth(doc.flows, 1).value, 62);
  nth(doc.flows, 0).step = 15;
  stepValue(doc, 0, -1);
  assert.equal(nth(doc.flows, 0).value, 5);
  stepValue(doc, 0, -1);
  assert.equal(nth(doc.flows, 0).value, 0);
  assert.ok(whyNotLess(doc, 0));
  assert.equal(whyNotLess(doc, 1), null);
});

test('a node taken away takes its flows, a node moves among those of its column, and a label is typed', () => {
  const doc = budget();
  assert.equal(moveAmong(doc, nodeOf(doc, 'net'), -1).slice(0, 2), 'n.');
  assert.deepEqual(
    nth(laidOut(doc).columns, 1).map(at => nth(doc.nodes, at).id),
    ['net', 'tax'],
  );
  relabel(doc, `n.${nodeOf(doc, 'rent')}`, '  Housing ');
  assert.equal(nth(doc.nodes, nodeOf(doc, 'rent')).name, 'Housing');
  removeElements(doc, [`n.${nodeOf(doc, 'net')}`]);
  assert.deepEqual(
    doc.flows.map(flow => flow.id),
    ['f1'],
  );
  removeElements(doc, ['f.0']);
  assert.deepEqual(doc.flows, []);
  assert.equal(doc.nodes.length, 4);
});

test('arranging gives the order in which the bands cross least, and the thickness stays within its bounds', () => {
  const doc: SankeyDocument = {
    sankey: 1,
    nodes: [
      { id: 'a', name: 'A' },
      { id: 'b', name: 'B' },
      { id: 'x', name: 'X' },
      { id: 'y', name: 'Y' },
    ],
    flows: [
      { id: 'f1', from: 'a', to: 'y', value: 5 },
      { id: 'f2', from: 'b', to: 'x', value: 5 },
    ],
  };
  assert.ok(crossingsOf(doc) > 0);
  assert.equal(whyNotArrange(doc), null);
  arrange(doc);
  assert.equal(crossingsOf(doc), 0);
  assert.ok(whyNotArrange(doc));
  scaleThickness(doc, 1);
  assert.equal(doc.thickness, 1.25);
  for (let n = 0; n < 40; n++) {
    if (!whyNotThicker(doc, 1)) {
      scaleThickness(doc, 1);
    }
  }
  assert.equal(doc.thickness, 10);
  assert.ok(whyNotThicker(doc, 1));
});

test('what is wrong with a diagram is found: its version, ids, colours, and flows that cannot be drawn', () => {
  const doc = budget();
  doc.sankey = 2;
  nth(doc.nodes, 1).color = 'mauve';
  nth(doc.nodes, 4).id = 'rent';
  doc.flows.push(
    { id: 'f5', from: 'net', to: 'nowhere', value: 1 },
    { id: 'f6', from: 'net', to: 'net', value: 1 },
    { id: 'f7', from: 'tax', to: 'net' },
    { id: 'f8', from: 'tax', to: 'income', value: -1 },
  );
  const codes = new Set(findingsOf(doc).map(finding => finding.code));
  for (const code of [
    'sankey.version',
    'sankey.unknown-color',
    'sankey.duplicate-id',
    'sankey.dangling-flow',
    'sankey.self-flow',
    'sankey.missing-value',
    'sankey.negative-value',
  ]) {
    assert.ok(codes.has(code), code);
  }
  const back = budget();
  back.flows.push({ id: 'f9', from: 'rent', to: 'income', value: 3 });
  assert.deepEqual(
    findingsOf(back).map(finding => finding.code),
    ['sankey.backward-flow'],
  );
});

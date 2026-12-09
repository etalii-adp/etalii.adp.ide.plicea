/* What the arrows of a causal loop diagram make of it (client/loops.ts): its cycles, which a loop can be said to be, and
   what is wrong with it after an arrow or a variable is taken away, an arrow is turned round or what it does is
   inverted; the context menu's Flip curve; and its visualization, the flow page of the desktop host and Visual Studio
   Code, made of the template copied byte for byte. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import type { CausalLoopDocument } from '../document';
import { cycleKey, cyclesOf, findingsOf, idsOfCycle, loopState } from '../client/loops';
import { flipCurve, invertLink, invertSign, removeVariable, setLoopCycle, unturnable } from '../client/operations';
import { laidOut } from '../client/layout';
import { flowData, flowPage, pageName } from '../client/flow-page/page';
import { TEMPLATE } from '../client/flow-page/template';
import { loopsDocOf, loopsSharedOf } from '../service/collaborate/objects';

/* the starter's shape: a reinforcing loop of four and a balancing loop of three, sharing Demand and Quality */
const diagram = (): CausalLoopDocument => ({
  variables: [
    { id: 'd', name: 'Demand', x: 230, y: 0 },
    { id: 'r', name: 'Revenue', x: 500, y: 110 },
    { id: 'i', name: 'Investment', x: 400, y: 300 },
    { id: 'q', name: 'Quality', x: 20, y: 300 },
    { id: 'w', name: 'Workload', x: 240, y: 150 },
  ],
  links: [
    { from: 0, to: 1, sign: '+' },
    { from: 1, to: 2, sign: '+' },
    { from: 2, to: 3, sign: '+', delay: true },
    { from: 3, to: 0, sign: '+' },
    { from: 0, to: 4, sign: '+' },
    { from: 4, to: 3, sign: '-' },
  ],
  loops: [
    { id: 'g', name: 'Growth', type: 'R', x: 400, y: 200 },
    { id: 'l', name: 'Limits', type: 'B', x: 168, y: 182 },
  ],
});
/* the diagram with each loop said to be its cycle */
const assigned = (): CausalLoopDocument => {
  const doc = diagram();
  setLoopCycle(doc, 0, [0, 1, 2, 3]);
  setLoopCycle(doc, 1, [0, 4, 3]);
  return doc;
};

test('the cycles of the arrows are found once each, and follow the arrows as they change', () => {
  const doc = diagram();
  assert.deepEqual(cyclesOf(doc), [
    [0, 4, 3],
    [0, 1, 2, 3],
  ]);
  doc.links.push({ from: 1, to: 0, sign: '-' });
  assert.equal(cyclesOf(doc).length, 3);
  removeVariable(doc, 3);
  assert.deepEqual(cyclesOf(doc), [[0, 1]]);
  assert.equal(cycleKey(['b', 'a', 'c']), cycleKey(['a', 'c', 'b']));
});

test('a loop said to be a cycle keeps its variables by their ids, and one without an id gets one', () => {
  const doc = diagram();
  delete doc.variables[4].id;
  setLoopCycle(doc, 1, [0, 4, 3]);
  assert.equal(doc.loops[1].members?.length, 3);
  assert.ok(doc.variables[4].id);
  assert.equal(cycleKey(doc.loops[1].members!), cycleKey(idsOfCycle(doc, [4, 3, 0])!));
  setLoopCycle(doc, 1, null);
  assert.equal(doc.loops[1].members, undefined);
  assert.deepEqual(findingsOf(assigned()), []);
});

test('a loop whose arrow is taken away, or whose variable is, is broken: an error', () => {
  const doc = assigned();
  doc.links.splice(1, 1);
  const [finding] = findingsOf(doc);
  assert.equal(finding.severity, 'error');
  assert.equal(finding.element, 'o.0');
  assert.match(finding.message, /Growth is broken: no relation leads Revenue → Investment/);

  const gone = assigned();
  removeVariable(gone, 4);
  assert.deepEqual(
    findingsOf(gone).map(one => [one.severity, one.element]),
    [['error', 'o.1']],
  );
});

test('a loop whose arrow runs against it, or whose arrows make it the other type, is warned of', () => {
  const doc = assigned();
  invertLink(doc, 1);
  assert.deepEqual(doc.links[1], { from: 2, to: 1, sign: '+' });
  assert.deepEqual(loopState(doc, 0).against, [1]);
  assert.deepEqual(
    findingsOf(doc).map(one => [one.severity, one.element]),
    [['warning', 'o.0']],
  );
  assert.match(findingsOf(doc)[0].message, /a relation runs against the direction of the loop/);

  const signs = assigned();
  invertSign(signs, 0);
  assert.equal(signs.links[0].sign, '-');
  const [finding] = findingsOf(signs);
  assert.equal(finding.severity, 'warning');
  assert.match(finding.message, /Growth is marked reinforcing, but its relations make it balancing/);
});

test('an arrow is not turned round where one leads the other way already', () => {
  const doc = diagram();
  doc.links.push({ from: 1, to: 0, sign: '-' });
  assert.ok(unturnable(doc, 0));
  invertLink(doc, 0);
  assert.deepEqual(doc.links[0], { from: 0, to: 1, sign: '+' });
});

test('a variable connected to nothing is warned of', () => {
  const doc = assigned();
  doc.variables.push({ id: 'x', name: 'Weather', x: 0, y: 400 });
  assert.deepEqual(
    findingsOf(doc).map(one => [one.severity, one.element, one.message]),
    [['warning', 'v.5', 'Weather is not connected to anything.']],
  );
});

test('Flip curve bends an arrow to the other side, and back', () => {
  const doc = diagram();
  const before = laidOut(doc).arrows[0]!;
  flipCurve(doc, 0);
  assert.equal(doc.links[0].flipped, true);
  const after = laidOut(doc).arrows[0]!;
  assert.equal(after.side, -before.side);
  assert.notEqual(after.d, before.d);
  flipCurve(doc, 0);
  assert.equal(doc.links[0].flipped, undefined);
});

test('the members of a loop and a flipped arrow are kept by a collaboration', () => {
  const doc = assigned();
  doc.links[2].flipped = true;
  assert.deepEqual(loopsDocOf(loopsSharedOf(doc)), doc);
});

test('the visualization is the copied flow page with the diagram written in', () => {
  assert.equal(
    createHash('sha256').update(TEMPLATE).digest('hex'),
    'fd6f5e53dc32f73cd0fdbed71a013a2947400fd863f4f1c82e6f5e7ee74c1b1e',
  );
  const doc = assigned();
  const { boxes, arrows } = laidOut(doc);
  const layout = { middles: boxes.map(box => ({ x: box.x, y: box.y })), sides: arrows.map(drawn => drawn?.side) };
  const data = JSON.parse(flowData(doc, layout)) as {
    v: [string, string, number, number, number, number][];
    l: [string, string, number, number, string, number, number][];
    o: [string, string, string[]][];
    c: string[];
  };
  assert.deepEqual(
    data.v.map(variable => variable[1]),
    ['Demand', 'Revenue', 'Investment', 'Quality', 'Workload'],
  );
  assert.deepEqual(data.l[2].slice(0, 4), ['v2', 'v3', 1, 1]);
  assert.deepEqual(data.l[5].slice(0, 3), ['v4', 'v3', -1]);
  assert.deepEqual(data.o, [
    ['R1', 'Growth', ['v0', 'v1', 'v2', 'v3']],
    ['B1', 'Limits', ['v0', 'v4', 'v3']],
  ]);
  assert.deepEqual(data.c.slice(0, 2), ['v0', 'v3']);

  /* a diagram whose loops say no cycle shows every cycle of its arrows */
  const found = JSON.parse(flowData(diagram(), layout)) as { o: [string, string, string[]][] };
  assert.deepEqual(
    found.o.map(loop => loop[0]),
    ['B1', 'R1'],
  );

  const page = flowPage(doc, layout, 'Growth <and> limits');
  assert.ok(page.includes('<title>Growth &lt;and&gt; limits</title>'));
  assert.ok(!page.includes('/*FLOW_PAGE_DATA*/'));
  assert.equal(pageName('Causal loops', new Date(2026, 11, 9, 7, 5)), 'Causal loops {2026-12-09 07.05}.html');
});

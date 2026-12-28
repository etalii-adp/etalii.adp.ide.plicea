/* The scenarios of a causal loop diagram (client/scenarios.ts): what a change made while a scenario is selected keeps
   as a change of that scenario, the diagram as the scenario has it, the list of what a scenario changes of None, and
   a change taken back. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { CausalLoopDocument } from '../document';
import { changeInScenario, deltasOf, deltaText, revertDelta } from '../format/scenarios/scenario-deltas';
import { effectiveOf } from '../format/scenarios/scenarios';
import { everythingOf, setPressure, setScenarioLink, setImpact } from '../format/scenarios/scenario-edits';
import { removeVariable } from '../format/operations';
import { leading, nth, present } from '../../../../../core/platform/present';

const diagram = (): CausalLoopDocument => ({
  variables: [
    { id: 'a', name: 'Demand', x: 0, y: 0 },
    { id: 'b', name: 'Revenue', x: 300, y: 0 },
    { id: 'c', name: 'Price', x: 150, y: 200 },
  ],
  links: [
    { from: 0, to: 1, sign: '+' },
    { from: 1, to: 2, sign: '+', delay: true },
    { from: 2, to: 0, sign: '-' },
  ],
  loops: [{ id: 'g', name: 'Limits', type: 'B', x: 150, y: 80 }],
  scenarios: [{ id: 's', name: 'Stress' }],
  scenario: 's',
});
const listed = (doc: CausalLoopDocument): string[] =>
  deltasOf(doc, nth(present(doc.scenarios, 'doc.scenarios'), 0)).map(delta => `${delta.of}: ${deltaText(delta)}`);

test('a change made while a scenario is selected is kept as one of the scenario, and the diagram stays as it was', () => {
  const doc = diagram();
  changeInScenario(doc, shown => {
    nth(shown.links, 0).sign = '-';
    nth(shown.links, 1).delay = undefined;
    shown.links.splice(2, 1);
    shown.variables.push({ id: 'n', name: 'Cost', x: 400, y: 200 });
    shown.links.push({ from: 3, to: 2, sign: '+' });
    shown.loops = [];
    setPressure(shown, 0, 0.8);
    setImpact(shown, 1, -2);
    /* where a variable is stays the diagram's own */
    nth(shown.variables, 0).x = 40;
  });
  assert.deepEqual(
    doc.links.map(link => [link.from, link.to, link.sign, !!link.delay]),
    [
      [0, 1, '+', false],
      [1, 2, '+', true],
      [2, 0, '-', false],
    ],
  );
  assert.equal(doc.loops.length, 1);
  assert.equal(doc.variables.length, 3);
  assert.equal(nth(doc.variables, 0).x, 40, 'a move goes to the diagram');
  assert.equal(nth(doc.variables, 0).pressure, undefined);
  assert.deepEqual(listed(doc), [
    'Cost: added',
    'Demand: pressure 0.8',
    'Revenue: impact -2x',
    'Demand → Revenue: lowers it (-)',
    'Revenue → Price: comes at once',
    'Price → Demand: taken away',
    'Cost → Price: added (+)',
    'Limits: taken away',
  ]);

  /* the diagram as the scenario has it */
  const shown = effectiveOf(doc);
  assert.deepEqual(
    shown.variables.map(variable => variable.name),
    ['Demand', 'Revenue', 'Price', 'Cost'],
  );
  assert.deepEqual(
    shown.links.map(link => [link.from, link.to, link.sign, !!link.delay]),
    [
      [0, 1, '-', false],
      [1, 2, '+', false],
      [3, 2, '+', false],
    ],
  );
  assert.equal(nth(shown.variables, 0).pressure, 0.8);
  assert.equal(nth(shown.variables, 1).impact, -2);
  assert.equal(shown.loops.length, 0);

  /* None shows the diagram, and everything any scenario adds is laid out once beside it */
  assert.equal(effectiveOf({ ...doc, scenario: undefined }).links.length, 3);
  const all = everythingOf(doc);
  assert.deepEqual(
    all.variables.map(variable => variable.name),
    ['Demand', 'Revenue', 'Price', 'Cost'],
  );
  assert.equal(all.links.length, 4);
});

test('an arrow turned round is one change, a variable taken away takes its arrows, and each change is taken back', () => {
  const doc = diagram();
  changeInScenario(doc, shown => {
    shown.links[0] = { from: 1, to: 0, sign: '+' };
    removeVariable(shown, 2);
  });
  assert.deepEqual(listed(doc), ['Price: taken away', 'Revenue → Demand: turned round']);
  const shown = effectiveOf(doc);
  assert.deepEqual(
    shown.links.map(link => [nth(shown.variables, link.from).name, nth(shown.variables, link.to).name]),
    [['Revenue', 'Demand']],
  );

  const [gone, turned] = leading(deltasOf(doc, nth(present(doc.scenarios, 'doc.scenarios'), 0)), 2);
  revertDelta(doc, 's', turned);
  assert.deepEqual(listed(doc), ['Price: taken away']);
  revertDelta(doc, 's', gone);
  assert.deepEqual(listed(doc), []);
  assert.deepEqual(
    present(doc.scenarios, 'doc.scenarios')[0],
    { id: 's', name: 'Stress' },
    'a scenario that changes nothing holds nothing',
  );
  assert.equal(effectiveOf(doc).links.length, 3);
});

test("a scenario's arrow said as the diagram says it is no change, and None changes the diagram itself", () => {
  const doc = diagram();
  changeInScenario(doc, shown => void (nth(shown.links, 0).sign = '-'));
  setScenarioLink(doc, 's', 'a', 'b', { delay: true });
  assert.deepEqual(listed(doc), ['Demand → Revenue: lowers it (-)', 'Demand → Revenue: comes late']);
  setScenarioLink(doc, 's', 'a', 'b', { sign: '+', delay: false });
  assert.deepEqual(listed(doc), []);

  /* with None selected the diagram is changed, and a scenario's change of a variable taken away goes with it */
  changeInScenario(doc, shown => {
    setPressure(shown, 2, 0.3);
  });
  delete doc.scenario;
  changeInScenario(doc, shown => void (nth(shown.links, 0).sign = '-'));
  assert.equal(nth(doc.links, 0).sign, '-');
  assert.deepEqual(listed(doc), ['Price: pressure 0.3']);
  changeInScenario(doc, shown => void removeVariable(shown, 2));
  assert.deepEqual(listed(doc), []);
});

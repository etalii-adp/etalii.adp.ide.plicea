/* What the causal loop diagram offers the agent a person set (service/agent.ts; an experiment): the diagram in words,
   and the functions that add, change and take away its variables, arrows and loops, each answering a new document and
   leaving the one it was given as it was. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { agent } from '../service/agent/agent';
import type { CausalLoopDocument } from '../document';
import { deltasOf, deltaText } from '../client/scenarios/scenario-deltas';
import { nth, present } from '../../../../../core/platform/present';

const run = (doc: CausalLoopDocument, name: string, args: Record<string, unknown>) => {
  const one = agent.functions.find(fn => fn.name === name);
  assert.ok(one, name);
  return one.run(doc, args);
};
const START: CausalLoopDocument = {
  variables: [
    { name: 'Demand', x: 0, y: 0 },
    { name: 'Revenue', x: 300, y: 0 },
  ],
  links: [{ from: 0, to: 1, sign: '+' }],
  loops: [],
};

test('the agent builds a loop: a variable put where nothing is, arrows, and a loop whose type the arrows say', () => {
  const before = structuredClone(START);
  const added = run(before, 'add_variable', { name: 'Investment' });
  assert.deepEqual(before, START, 'the document it was given stays as it was');
  const doc = present(added.document, 'added.document');
  const investment = present(doc.variables[2], 'doc.variables[2]');
  assert.equal(investment.name, 'Investment');
  assert.match(present(investment.id, 'investment.id'), /^[0-9a-z]{25}$/);
  /* not on top of another */
  for (const other of doc.variables.slice(0, 2)) {
    assert.ok(Math.abs(other.x - investment.x) > 100 || Math.abs(other.y - investment.y) > 50);
  }
  assert.equal(added.label, 'Add Investment');

  const one = present(
    run(doc, 'set_arrow', { from: 'revenue', to: 'Investment', sign: '+' }).document,
    "run(doc, 'set_arrow', { from: 'revenue', to: 'Investment'...",
  );
  const two = present(
    run(one, 'set_arrow', { from: 'Investment', to: 'Demand', sign: '-', delay: true }).document,
    "run(one, 'set_arrow', { from: 'Investment', to: 'Demand',...",
  );
  assert.deepEqual(two.links.at(-1), { from: 2, to: 0, sign: '-', delay: true });
  const marked = run(two, 'mark_loop', { name: 'Growth', variables: ['Demand', 'Revenue', 'Investment'] });
  const loop = present(
    present(marked.document, 'marked.document').loops[0],
    "present(marked.document, 'marked.document').loops[0]",
  );
  /* one arrow lowers: balancing, worked out from the arrows */
  assert.equal(loop.type, 'B');
  assert.equal(present(loop.members, 'loop.members').length, 3);
  assert.ok(present(marked.document, 'marked.document').variables.every(variable => variable.id));
  assert.match(marked.said, /Marked B "Growth": Demand → Revenue → Investment → Demand/);
  const described = agent.describe(present(marked.document, 'marked.document'));
  assert.match(described, /- "Investment" → "Demand" \(-\), with a delay/);
  assert.match(described, /- B "Growth" \(id [0-9a-z]{25}\): Demand → Revenue → Investment → Demand/);
  assert.match(described, /Cycles of the arrows that no loop marks \(0\)/);
});

test('a variable taken away takes its arrows; what cannot be done is said, and nothing is changed', () => {
  const removed = run(START, 'remove_variable', { variable: 'Demand' });
  assert.deepEqual(present(removed.document, 'removed.document').links, []);
  assert.equal(removed.said, 'Took "Demand" away, with 1 arrow.');
  assert.throws(
    () => run(START, 'rename_variable', { variable: 'Profit', name: 'X' }),
    /No variable is called "Profit"\. The variables are: "Demand", "Revenue"\./,
  );
  assert.throws(
    () => run(START, 'mark_loop', { name: 'L', variables: ['Demand', 'Revenue'] }),
    /No arrow leads "Revenue" → "Demand"/,
  );
  assert.throws(() => run(START, 'set_arrow', { from: 'Demand', to: 'Demand', sign: '+' }), /itself/);
  assert.throws(() => run(START, 'set_arrow', { from: 'Demand', to: 'Revenue', sign: 'up' }), /sign is/);
  assert.match(agent.describe(START), /What is wrong \(0\)/);
});

test('a document is read from its file and written as the tool writes it', () => {
  assert.deepEqual(agent.read(agent.write(START)), START);
  assert.deepEqual(agent.read(JSON.stringify(START, null, 2) + '\n'), START, 'an older file, in JSON');
  assert.throws(() => agent.read('{"variables": []}'), /variables, links and loops/);
});

test("the agent says what is better for a variable, and an arrow is flipped or a loop's mark moved", () => {
  const inspected = run(START, 'set_inspection', { variable: 'demand', inspection: 'full' });
  assert.equal(nth(present(inspected.document, 'inspected.document').variables, 0).inspect, 'full');
  assert.equal(nth(present(inspected.document, 'inspected.document').variables, 1).inspect, undefined);
  assert.match(
    agent.describe(present(inspected.document, 'inspected.document')),
    /- "Demand" at x 0, y 0, what is better for it: full is better/,
  );
  const neutral = run(present(inspected.document, 'inspected.document'), 'set_inspection', {
    variable: 'Demand',
    inspection: 'neutral',
  });
  assert.equal(nth(present(neutral.document, 'neutral.document').variables, 0).inspect, undefined);
  assert.throws(() => run(START, 'set_inspection', { variable: 'Demand', inspection: 'high' }), /"neutral", "full"/);

  const flipped = run(START, 'set_arrow', { from: 'Demand', to: 'Revenue', sign: '+', flipped: true });
  assert.equal(nth(present(flipped.document, 'flipped.document').links, 0).flipped, true);
  assert.match(flipped.said, /curve flipped/);
  const unflipped = run(present(flipped.document, 'flipped.document'), 'set_arrow', {
    from: 'Demand',
    to: 'Revenue',
    sign: '+',
    flipped: false,
  });
  assert.equal(nth(present(unflipped.document, 'unflipped.document').links, 0).flipped, undefined);

  const two = present(
    run(START, 'set_arrow', { from: 'Revenue', to: 'Demand', sign: '-' }).document,
    "run(START, 'set_arrow', { from: 'Revenue', to: 'Demand', ...",
  );
  const marked = run(two, 'mark_loop', { name: 'Growth', variables: ['Demand', 'Revenue'] });
  const moved = run(present(marked.document, 'marked.document'), 'change_loop', { loop: 'Growth', x: 120, y: 60 });
  assert.deepEqual(
    [
      nth(present(moved.document, 'moved.document').loops, 0).x,
      nth(present(moved.document, 'moved.document').loops, 0).y,
    ],
    [120, 60],
  );
  assert.throws(
    () => run(present(marked.document, 'marked.document'), 'change_loop', { loop: 'Growth', x: 120 }),
    /x and y go together/,
  );
  const uncycled = run(present(marked.document, 'marked.document'), 'change_loop', { loop: 'Growth', variables: [] });
  assert.equal(nth(present(uncycled.document, 'uncycled.document').loops, 0).members, undefined);
  const recycled = run(present(uncycled.document, 'uncycled.document'), 'change_loop', {
    loop: 'Growth',
    variables: ['Revenue', 'Demand'],
  });
  assert.equal(nth(present(recycled.document, 'recycled.document').loops, 0).members?.length, 2);
  assert.throws(() => run(START, 'change_loop', { loop: 'Growth', variables: ['Demand'] }), /No loop|two variables/);
});

test('the agent sets the pressures and the scenarios that overwrite them, as the property grid does', () => {
  /* the pressure of an originating variable, where None is selected, is the diagram's own value, kept to 0.05 */
  const pressed = run(START, 'set_pressure', { variable: 'Demand', pressure: 0.62 });
  assert.equal(nth(present(pressed.document, 'pressed.document').variables, 0).pressure, 0.6);
  assert.match(pressed.said, /Set the pressure of "Demand" to 0.6\./);
  assert.match(agent.describe(present(pressed.document, 'pressed.document')), /- "Demand": 0.6/);
  assert.throws(() => run(START, 'set_pressure', { variable: 'Demand', pressure: 1.5 }), /from 0 to 1/);

  /* a scenario, selected; what is set now overwrites the diagram's own value in it */
  const added = run(present(pressed.document, 'pressed.document'), 'add_scenario', { name: 'Calm' });
  const chosen = run(present(added.document, 'added.document'), 'select_scenario', { scenario: 'calm' });
  assert.equal(
    present(chosen.document, 'chosen.document').scenario,
    nth(
      present(
        present(chosen.document, 'chosen.document').scenarios,
        "present(chosen.document, 'chosen.document').scenarios",
      ),
      0,
    ).id,
  );
  assert.match(agent.describe(present(chosen.document, 'chosen.document')), /Scenarios \(1\); "Calm" is selected/);

  const over = run(present(chosen.document, 'chosen.document'), 'set_pressure', { variable: 'Demand', pressure: 0.2 });
  assert.equal(
    nth(present(over.document, 'over.document').variables, 0).pressure,
    0.6,
    "the diagram's own value stays",
  );
  const entry = present(
    nth(
      present(present(over.document, 'over.document').scenarios, "present(over.document, 'over.document').scenarios"),
      0,
    ).values,
    "present(present(over.document, 'over.document').scenarios...",
  ).find(one => one.variable === nth(present(over.document, 'over.document').variables, 0).id);
  assert.equal(entry?.pressure, 0.2);
  assert.match(over.said, /Set the pressure of "Demand" to 0.2, in scenario "Calm"/);

  /* the impact of a variable in the scenario that is selected */
  const impacted = run(present(over.document, 'over.document'), 'set_impact', { variable: 'Revenue', impact: -3 });
  const factor = present(
    nth(
      present(
        present(impacted.document, 'impacted.document').scenarios,
        "present(impacted.document, 'impacted.document').scenarios",
      ),
      0,
    ).values,
    "present(present(impacted.document, 'impacted.document').s...",
  ).find(one => one.variable === nth(present(impacted.document, 'impacted.document').variables, 1).id);
  assert.equal(factor?.impact, -3);
  assert.match(impacted.said, /Set the impact of "Revenue" in "Calm" to -3x\./);
  assert.throws(() => run(START, 'set_impact', { variable: 'Demand', impact: 2 }), /No scenario is selected/);
  assert.throws(
    () => run(present(chosen.document, 'chosen.document'), 'set_impact', { variable: 'Demand', impact: 4 }),
    /impact is one of -10, -5, -3, -2, 1, 2, 3, 5, 10/,
  );
  assert.match(
    agent.describe(present(impacted.document, 'impacted.document')),
    /- "Calm" \(id [0-9a-z]{25}\) \(selected\): "Demand" pressure 0.2; "Revenue" impact -3x/,
  );

  /* the Properties list the variations a scenario makes rather than count them; an overwrite that says nothing is none */
  const listed = (doc: CausalLoopDocument) =>
    deltasOf(doc, nth(present(doc.scenarios, 'doc.scenarios'), 0)).map(delta => `${delta.of}: ${deltaText(delta)}`);
  assert.deepEqual(listed(present(impacted.document, 'impacted.document')), [
    'Demand: pressure 0.2',
    'Revenue: impact -3x',
  ]);
  const undone = run(present(impacted.document, 'impacted.document'), 'set_impact', { variable: 'Revenue', impact: 1 });
  assert.deepEqual(listed(present(undone.document, 'undone.document')), ['Demand: pressure 0.2']);

  /* renamed, taken away with the one that is selected, and None selected again */
  const renamed = run(present(impacted.document, 'impacted.document'), 'rename_scenario', {
    scenario: 'Calm',
    name: 'Stress',
  });
  assert.equal(
    nth(
      present(
        present(renamed.document, 'renamed.document').scenarios,
        "present(renamed.document, 'renamed.document').scenarios",
      ),
      0,
    ).name,
    'Stress',
  );
  const removed = run(present(renamed.document, 'renamed.document'), 'remove_scenario', { scenario: 'Stress' });
  assert.equal(present(removed.document, 'removed.document').scenarios, undefined);
  assert.equal(
    present(removed.document, 'removed.document').scenario,
    undefined,
    'the one selected was taken away: None is selected',
  );
  const none = run(present(chosen.document, 'chosen.document'), 'select_scenario', { scenario: 'none' });
  assert.equal(present(none.document, 'none.document').scenario, undefined);
  assert.throws(() => run(START, 'select_scenario', { scenario: 'Nowhere' }), /No scenario is called "Nowhere"/);
});

/* What the causal loop diagram offers the agent a person set (service/agent.ts; an experiment): the diagram in words,
   and the functions that add, change and take away its variables, arrows and loops, each answering a new document and
   leaving the one it was given as it was. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { agent } from '../service/agent/agent';
import type { CausalLoopDocument } from '../document';
import { deltasOf, deltaText } from '../client/scenarios';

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
  const doc = added.document!;
  const investment = doc.variables[2]!;
  assert.equal(investment.name, 'Investment');
  assert.match(investment.id!, /^[0-9a-z]{25}$/);
  /* not on top of another */
  for (const other of doc.variables.slice(0, 2)) {
    assert.ok(Math.abs(other.x - investment.x) > 100 || Math.abs(other.y - investment.y) > 50);
  }
  assert.equal(added.label, 'Add Investment');

  const one = run(doc, 'set_arrow', { from: 'revenue', to: 'Investment', sign: '+' }).document!;
  const two = run(one, 'set_arrow', { from: 'Investment', to: 'Demand', sign: '-', delay: true }).document!;
  assert.deepEqual(two.links.at(-1), { from: 2, to: 0, sign: '-', delay: true });
  const marked = run(two, 'mark_loop', { name: 'Growth', variables: ['Demand', 'Revenue', 'Investment'] });
  const loop = marked.document!.loops[0]!;
  /* one arrow lowers: balancing, worked out from the arrows */
  assert.equal(loop.type, 'B');
  assert.equal(loop.members!.length, 3);
  assert.ok(marked.document!.variables.every(variable => variable.id));
  assert.match(marked.said, /Marked B "Growth": Demand → Revenue → Investment → Demand/);
  const described = agent.describe(marked.document!);
  assert.match(described, /- "Investment" → "Demand" \(-\), with a delay/);
  assert.match(described, /- B "Growth" \(id [0-9a-z]{25}\): Demand → Revenue → Investment → Demand/);
  assert.match(described, /Cycles of the arrows that no loop marks \(0\)/);
});

test('a variable taken away takes its arrows; what cannot be done is said, and nothing is changed', () => {
  const removed = run(START, 'remove_variable', { variable: 'Demand' });
  assert.deepEqual(removed.document!.links, []);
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
  assert.equal(agent.write(START), JSON.stringify(START, null, 2) + '\n');
  assert.throws(() => agent.read('{"variables": []}'), /variables, links and loops/);
});

test("the agent says what is better for a variable, and an arrow is flipped or a loop's mark moved", () => {
  const inspected = run(START, 'set_inspection', { variable: 'demand', inspection: 'full' });
  assert.equal(inspected.document!.variables[0].inspect, 'full');
  assert.equal(inspected.document!.variables[1].inspect, undefined);
  assert.match(agent.describe(inspected.document!), /- "Demand" at x 0, y 0, what is better for it: full is better/);
  const neutral = run(inspected.document!, 'set_inspection', { variable: 'Demand', inspection: 'neutral' });
  assert.equal(neutral.document!.variables[0].inspect, undefined);
  assert.throws(() => run(START, 'set_inspection', { variable: 'Demand', inspection: 'high' }), /"neutral", "full"/);

  const flipped = run(START, 'set_arrow', { from: 'Demand', to: 'Revenue', sign: '+', flipped: true });
  assert.equal(flipped.document!.links[0].flipped, true);
  assert.match(flipped.said, /curve flipped/);
  const unflipped = run(flipped.document!, 'set_arrow', { from: 'Demand', to: 'Revenue', sign: '+', flipped: false });
  assert.equal(unflipped.document!.links[0].flipped, undefined);

  const two = run(START, 'set_arrow', { from: 'Revenue', to: 'Demand', sign: '-' }).document!;
  const marked = run(two, 'mark_loop', { name: 'Growth', variables: ['Demand', 'Revenue'] });
  const moved = run(marked.document!, 'change_loop', { loop: 'Growth', x: 120, y: 60 });
  assert.deepEqual([moved.document!.loops[0].x, moved.document!.loops[0].y], [120, 60]);
  assert.throws(() => run(marked.document!, 'change_loop', { loop: 'Growth', x: 120 }), /x and y go together/);
  const uncycled = run(marked.document!, 'change_loop', { loop: 'Growth', variables: [] });
  assert.equal(uncycled.document!.loops[0].members, undefined);
  const recycled = run(uncycled.document!, 'change_loop', { loop: 'Growth', variables: ['Revenue', 'Demand'] });
  assert.equal(recycled.document!.loops[0].members?.length, 2);
  assert.throws(() => run(START, 'change_loop', { loop: 'Growth', variables: ['Demand'] }), /No loop|two variables/);
});

test('the agent sets the pressures and the scenarios that overwrite them, as the property grid does', () => {
  /* the pressure of an originating variable, where None is selected, is the diagram's own value, kept to 0.05 */
  const pressed = run(START, 'set_pressure', { variable: 'Demand', pressure: 0.62 });
  assert.equal(pressed.document!.variables[0].pressure, 0.6);
  assert.match(pressed.said, /Set the pressure of "Demand" to 0.6\./);
  assert.match(agent.describe(pressed.document!), /- "Demand": 0.6/);
  assert.throws(() => run(START, 'set_pressure', { variable: 'Demand', pressure: 1.5 }), /from 0 to 1/);

  /* a scenario, selected; what is set now overwrites the diagram's own value in it */
  const added = run(pressed.document!, 'add_scenario', { name: 'Calm' });
  const chosen = run(added.document!, 'select_scenario', { scenario: 'calm' });
  assert.equal(chosen.document!.scenario, chosen.document!.scenarios![0].id);
  assert.match(agent.describe(chosen.document!), /Scenarios \(1\); "Calm" is selected/);

  const over = run(chosen.document!, 'set_pressure', { variable: 'Demand', pressure: 0.2 });
  assert.equal(over.document!.variables[0].pressure, 0.6, "the diagram's own value stays");
  const entry = over.document!.scenarios![0].values!.find(one => one.variable === over.document!.variables[0].id);
  assert.equal(entry?.pressure, 0.2);
  assert.match(over.said, /Set the pressure of "Demand" to 0.2, in scenario "Calm"/);

  /* the impact of a variable in the scenario that is selected */
  const impacted = run(over.document!, 'set_impact', { variable: 'Revenue', impact: -3 });
  const factor = impacted.document!.scenarios![0].values!.find(
    one => one.variable === impacted.document!.variables[1].id,
  );
  assert.equal(factor?.impact, -3);
  assert.match(impacted.said, /Set the impact of "Revenue" in "Calm" to -3x\./);
  assert.throws(() => run(START, 'set_impact', { variable: 'Demand', impact: 2 }), /No scenario is selected/);
  assert.throws(
    () => run(chosen.document!, 'set_impact', { variable: 'Demand', impact: 4 }),
    /impact is one of -10, -5, -3, -2, 1, 2, 3, 5, 10/,
  );
  assert.match(
    agent.describe(impacted.document!),
    /- "Calm" \(id [0-9a-z]{25}\) \(selected\): "Demand" pressure 0.2; "Revenue" impact -3x/,
  );

  /* the Properties list the variations a scenario makes rather than count them; an overwrite that says nothing is none */
  const listed = (doc: CausalLoopDocument) =>
    deltasOf(doc, doc.scenarios![0]).map(delta => `${delta.of}: ${deltaText(delta)}`);
  assert.deepEqual(listed(impacted.document!), ['Demand: pressure 0.2', 'Revenue: impact -3x']);
  const undone = run(impacted.document!, 'set_impact', { variable: 'Revenue', impact: 1 });
  assert.deepEqual(listed(undone.document!), ['Demand: pressure 0.2']);

  /* renamed, taken away with the one that is selected, and None selected again */
  const renamed = run(impacted.document!, 'rename_scenario', { scenario: 'Calm', name: 'Stress' });
  assert.equal(renamed.document!.scenarios![0].name, 'Stress');
  const removed = run(renamed.document!, 'remove_scenario', { scenario: 'Stress' });
  assert.equal(removed.document!.scenarios, undefined);
  assert.equal(removed.document!.scenario, undefined, 'the one selected was taken away: None is selected');
  const none = run(chosen.document!, 'select_scenario', { scenario: 'none' });
  assert.equal(none.document!.scenario, undefined);
  assert.throws(() => run(START, 'select_scenario', { scenario: 'Nowhere' }), /No scenario is called "Nowhere"/);
});

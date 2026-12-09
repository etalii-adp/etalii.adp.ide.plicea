/* What the causal loop diagram offers the agent a person set (service/agent.ts; an experiment): the diagram in words,
   and the functions that add, change and take away its variables, arrows and loops, each answering a new document and
   leaving the one it was given as it was. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { agent } from '../service/agent/agent';
import type { CausalLoopDocument } from '../document';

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
  assert.match(investment.id!, /^[0-9a-z]{12}$/);
  /* not on top of another */
  for (const other of doc.variables.slice(0, 2))
    assert.ok(Math.abs(other.x - investment.x) > 100 || Math.abs(other.y - investment.y) > 50);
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
  assert.match(described, /- B "Growth" \(id [0-9a-z]{12}\): Demand → Revenue → Investment → Demand/);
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

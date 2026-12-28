/* What a Wardley map offers the agent a person set (service/agent/agent.ts): the value chain in words, and the
   functions that draw, change and take away components and what they need. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { present } from '../../../../../core/platform/present';
import type { WardleyDocument } from '../document';
import { agent } from '../service/agent/agent';
import { newExampleFile } from '../disk/starter';

function run(
  doc: WardleyDocument,
  name: string,
  args: Record<string, unknown>,
): { doc: WardleyDocument; said: string } {
  const done = present(
    agent.functions.find(fn => fn.name === name),
    name,
  ).run(doc, args);
  return { doc: agent.read(agent.write(done.document ?? doc)), said: done.said };
}

test('a value chain is added in one call, with what each component needs', () => {
  const { doc, said } = run(agent.read(''), 'add_components', {
    components: [
      { name: 'Customer', visibility: 0.95, evolution: 0.5, user: true, needs: ['Tea', 'Milk'] },
      { name: 'Tea', visibility: 0.801, evolution: 0.6 },
      { name: 'tea', visibility: 0.5, evolution: 0.5 },
    ],
  });
  assert.match(
    said,
    /Added 2 components and 1 of what they need\. Refused 1 .*called "tea" already.*Not joined: .*"Milk"/,
  );
  /* each is known by an id of its own, as one that a person adds is */
  const [customer, tea] = doc.components.map(one => one.id);
  assert.match(`${customer} ${tea}`, /^[0-9a-z]{25} [0-9a-z]{25}$/);
  assert.deepEqual(doc, {
    components: [
      { id: customer, name: 'Customer', visibility: 0.95, evolution: 0.5, user: true },
      { id: tea, name: 'Tea', visibility: 0.8, evolution: 0.6 },
    ],
    needs: [[0, 1]],
  });
  assert.match(
    agent.describe(doc),
    /- "Customer" \(id [0-9a-z]{25}\), a user: visibility 0\.95, evolution 0\.5 \(Product and rental\); needs "Tea"/,
  );
});

test('a component is changed and taken away, and what needs what follows', () => {
  const start = newExampleFile();
  const changed = run(start, 'change_component', {
    component: 'capability',
    name: 'Ability',
    stays: true,
    evolution: 0.9,
  });
  assert.deepEqual(changed.doc.components[2], { name: 'Ability', visibility: 0.58, evolution: 0.9 });
  const removed = run(start, 'remove_component', { component: 'What the user needs' }).doc;
  assert.deepEqual(removed.needs, [
    [1, 2],
    [2, 3],
  ]);
  const joined = run(removed, 'add_need', { component: 'User', needs: 'Capability' }).doc;
  assert.deepEqual(joined.needs.at(-1), [0, 1]);
  assert.throws(() => run(joined, 'add_need', { component: 'Capability', needs: 'User' }), /joined already/);
  assert.equal(run(joined, 'remove_need', { component: 'User', needs: 'Capability' }).doc.needs.length, 2);
  assert.equal(start.components.length, 5, 'the document it was given stays as it was');
});

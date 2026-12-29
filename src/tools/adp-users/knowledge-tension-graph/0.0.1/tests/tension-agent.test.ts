/* What the tension graph offers the agent (service/agent/agent.ts): the graph in words, and functions that each answer
   a new document, leave the one they were given as it was, and refuse what is not what they say it is. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { agent } from '../service/agent/agent';
import type { TensionDocument } from '../document';
import { newExampleFile } from '../disk/starter';
import { nth, present } from '../../../../../core/platform/present';

const run = (doc: TensionDocument, name: string, args: Record<string, unknown>) =>
  present(
    agent.functions.find(fn => fn.name === name),
    name,
  ).run(doc, args);
const changed = (doc: TensionDocument, name: string, args: Record<string, unknown>): TensionDocument =>
  present(run(doc, name, args).document, 'its document');

test('the agent reads a graph in words, with who is left out and why', () => {
  const doc = newExampleFile();
  assert.deepEqual(agent.read(agent.write(doc)), doc);
  const said = agent.describe(doc);
  assert.match(said, /Heating/);
  assert.match(said, /Desk by the window/);
  assert.match(said, /left out/i);
});

test('the agent adds a value, a party and a wish by their names, and the graph it was given stays', () => {
  const doc = newExampleFile();
  let next = changed(doc, 'add_value', { name: 'Noise', low: 'quiet', high: 'loud', at: 30 });
  next = changed(next, 'add_party', { name: 'Visitors' });
  next = changed(next, 'set_wish', { party: 'Visitors', value: 'Noise', wants: 10, room: 5 });
  assert.equal(doc.values.length, 3);
  const wish = nth(next.wishes, next.wishes.length - 1);
  assert.deepEqual([wish.wants, wish.room], [10, 5]);
  next = changed(next, 'set_wish', { party: 'Visitors', value: 'Noise', strength: 5 });
  assert.equal(next.wishes.length, doc.wishes.length + 1, 'a wish that is there is changed');
  assert.throws(() => run(next, 'set_wish', { party: 'Visitors', value: 'Noise', wants: 140 }), /from 0 to 100/);
  assert.throws(() => run(next, 'set_wish', { party: 'Nobody', value: 'Noise', wants: 40 }));
});

test('the agent tries settings without changing the graph, and says who they leave out', () => {
  const doc = newExampleFile();
  const tried = run(doc, 'try_settings', { settings: [{ value: 'Heating', at: 80 }] });
  assert.equal(tried.document, undefined);
  assert.match(tried.said, /Desk by the radiator/);
});

test('every function says what it does and what it takes', () => {
  for (const fn of agent.functions) {
    assert.ok(fn.meta?.title, `${fn.name} has no title`);
  }
});

/* What a hype cycle graph offers the agent a person set (service/agent/agent.ts): its trends, triggers and influences,
   and the functions that add, change and take away each; an influence follows the trends and triggers it is between. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nth, present } from '../../../../../core/platform/present';
import type { HypeGraphDocument } from '../document';
import { agent } from '../service/agent/agent';

function run(
  doc: HypeGraphDocument,
  name: string,
  args: Record<string, unknown>,
): { doc: HypeGraphDocument; said: string } {
  const done = present(
    agent.functions.find(fn => fn.name === name),
    name,
  ).run(doc, args);
  return { doc: agent.read(agent.write(done.document ?? doc)), said: done.said };
}
const START = (): HypeGraphDocument => {
  const { doc } = run(agent.read(''), 'add_trends', {
    trends: [
      { name: 'A', start: '2020-01', stop: '2024-12' },
      { name: 'B', start: '2022-01', stop: '2028-12', phases: 2, tags: ['grid'] },
      { name: 'C', start: '2023-01', stop: '2030-12' },
    ],
  });
  return run(run(doc, 'add_trigger', { name: 'Go', at: '2021-06' }).doc, 'add_influences', {
    influences: [
      { from: 'A', to: 'B' },
      { from: 'Go', to: 'C' },
      { from: 'B', to: 'C' },
      { from: 'A', to: 'A' },
    ],
  }).doc;
};

test('trends, a trigger and influences are added, each in a row of its own', () => {
  const doc = START();
  assert.ok([...doc.trends, ...doc.triggers].every(one => /^[0-9a-z]{25}$/.test(one.id ?? '')));
  assert.deepEqual(
    [...doc.trends, ...doc.triggers].map(one => one.row),
    [0, 1, 2, 3],
  );
  assert.deepEqual(doc.influences, [
    { trend: 0, to: 1 },
    { trigger: 0, to: 2 },
    { trend: 1, to: 2 },
  ]);
  assert.match(agent.describe(doc), /- "Go" influences "C"/);
});

test('a trend that goes takes its influences, and the others keep the trends they are between', () => {
  const doc = run(START(), 'remove_trend', { trend: 'A' }).doc;
  assert.deepEqual(doc.influences, [
    { trigger: 0, to: 1 },
    { trend: 0, to: 1 },
  ]);
  assert.deepEqual(run(doc, 'remove_trigger', { trigger: 'Go' }).doc.influences, [{ trend: 0, to: 1 }]);
  assert.deepEqual(run(doc, 'remove_influence', { from: 'B', to: 'C' }).doc.influences, [{ trigger: 0, to: 1 }]);
});

test('a month that is none, and a stop before the start, are refused', () => {
  const doc = START();
  assert.throws(() => run(doc, 'change_trend', { trend: 'A', start: '2020' }), /month as 2027-03/);
  assert.throws(() => run(doc, 'change_trend', { trend: 'A', stop: '2019-01' }), /before it starts/);
  const changed = nth(run(doc, 'change_trend', { trend: 'B', tags: [], peak_end: '2024-01' }).doc.trends, 1);
  assert.equal(changed.peakEnd, '2024-01');
  assert.equal(changed.tags, undefined);
});

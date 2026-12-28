/* A queue of 1,000 entries (etalii.adp spec 111, T025, SC-004): read, and changed by writing the lines of what changed
   alone, well within the budget that lets the queue open in under two seconds and a key show in under 100 ms. The
   budgets are loose for the Build workflow's computers; the browser's own timing is test/e2e/prompt-queue-large.mjs. */
// tag: timing
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addedEntry, changedEntries, changedEntry, readQueue } from '../format/queue';
import { EXAMPLE } from './queue-example';
import { nth } from '../../../../../core/platform/present';

const ENTRIES = 1000;
const head = EXAMPLE.split('## Prompts')[0];
const LARGE =
  `${head}## Prompts\n\n` +
  Array.from(
    { length: ENTRIES },
    (_, at) => `- [ ] **Type ${at % 7}**\n  Prompt number ${at + 1}, of a few words.\n`,
  ).join('');
/* the fastest of three runs: what the code costs, rather than a pause of a computer busy with other test files at
   once (one change once took 71 ms on the Build workflow's computer, where it takes 3 ms) */
const timed = <T>(run: () => T): { took: number; result: T } => {
  let took = Infinity;
  let result!: T;
  for (let round = 0; round < 3; round++) {
    const at = performance.now();
    result = run();
    took = Math.min(took, performance.now() - at);
  }
  return { took, result };
};

test('a queue of 1,000 entries is read in well under the time it has to open', () => {
  readQueue(LARGE);
  const { took, result } = timed(() => readQueue(LARGE));
  assert.equal(result.entries.length, ENTRIES);
  assert.equal(nth(result.entries, 999).prompt, 'Prompt number 1000, of a few words.');
  assert.ok(took < 200, `reading took ${Math.round(took)} ms`);
});

test('a change to one entry of 1,000, and to all of them, writes only their lines, in well under the time of a key', () => {
  const one = timed(() => changedEntry(LARGE, 500, { type: 'Type 5x' }));
  const before = LARGE.split('\n');
  const after = one.result.split('\n');
  assert.equal(after.length, before.length);
  assert.deepEqual(
    after.flatMap((line, at) => (line === before[at] ? [] : [line])),
    ['- [ ] **Type 5x**'],
  );
  assert.ok(one.took < 50, `one change took ${Math.round(one.took)} ms`);
  const all = timed(() =>
    changedEntries(
      LARGE,
      Array.from({ length: ENTRIES }, (_, at) => at),
      { state: 'processing' },
    ),
  );
  assert.equal(readQueue(all.result).entries.filter(entry => entry.state === 'processing').length, ENTRIES);
  assert.ok(all.took < 500, `changing every entry took ${Math.round(all.took)} ms`);
  const added = timed(() => addedEntry(LARGE, { type: 'New', prompt: 'The last one.' }));
  assert.equal(readQueue(added.result.text).entries.length, ENTRIES + 1);
  assert.ok(added.took < 50, `adding took ${Math.round(added.took)} ms`);
});

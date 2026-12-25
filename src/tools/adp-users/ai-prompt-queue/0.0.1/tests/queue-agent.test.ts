/* What a prompt queue offers the agent a person set (service/agent/agent.ts): its prompts by their places, and the
   functions that add, change, move and take them away, each a splice that leaves the rest of the file as it was. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { present } from '../../../../../core/platform/present';
import { agent } from '../service/agent/agent';
import { EXAMPLE } from './queue-example';

function run(doc: string, name: string, args: Record<string, unknown>): { text: string; said: string } {
  const done = present(
    agent.functions.find(fn => fn.name === name),
    name,
  ).run(doc, args);
  return { text: done.document ?? doc, said: done.said };
}

test('the agent reads the header and the prompts, each with its place and its state', () => {
  const read = agent.describe(EXAMPLE);
  assert.match(read, /^Title: Next for the agent\nDescription: What we ask/);
  assert.match(read, /1\. \[processed\] Fix\n {3}Correct the typo/);
  assert.match(read, /2\. \[processing\] Docs/);
  assert.match(read, /4\. \[prepared\]\n/);
});

test('prompts are added where asked, changed, moved and taken away', () => {
  const added = run(EXAMPLE, 'add_prompts', { prompts: [{ type: 'A' }, { prompt: 'Two\nlines' }, {}], before: 2 });
  assert.match(added.said, /Added 2 prompts\. Refused 1/);
  assert.match(
    added.text,
    /typo on the start page\.\n- \[ \] \*\*A\*\*\n- \[ \]\n {2}Two\n {2}lines\n- \[ \] \*\*Docs/,
  );
  const done = run(EXAMPLE, 'change_prompt', { place: 2, state: 'processed' });
  assert.equal(done.text, EXAMPLE.replace('- [ ] **Docs** (processing)', '- [x] **Docs**'));
  const moved = run(EXAMPLE, 'move_prompt', { place: 4, before: 1 });
  assert.match(moved.said, /prompt 1 now/);
  assert.match(moved.text, /## Prompts\n\n- \[ \]\n {2}A prompt without a type\.\n- \[x\] \*\*Fix/);
  assert.doesNotMatch(run(EXAMPLE, 'remove_prompt', { place: 1 }).text, /typo/);
  assert.throws(() => run(EXAMPLE, 'remove_prompt', { place: 5 }), /place from 1 to 4/);
  assert.throws(() => run(EXAMPLE, 'change_prompt', { place: 4, prompt: '' }), /not empty/);
});

test('the title and the fields of the queue are written', () => {
  const { text } = run(EXAMPLE, 'change_header', { title: 'Later', target: 'Another agent' });
  assert.equal(
    text,
    EXAMPLE.replace('# Next for the agent', '# Later').replace('Claude Code in etalii.adp.ide.plicea', 'Another agent'),
  );
});

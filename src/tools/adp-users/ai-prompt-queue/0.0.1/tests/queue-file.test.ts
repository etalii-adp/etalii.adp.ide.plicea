/* The file of a prompt queue (etalii.adp spec 111, contracts/prompt-queue-file.md): read from its text, and changed by
   writing only the lines of what changed, so that every other byte of the file stays as it was. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  addedEntry,
  changedEntries,
  changedEntry,
  changedField,
  changedTitle,
  entryLines,
  fieldOf,
  movedBefore,
  movedEntries,
  movedEntry,
  readQueue,
  removedEntries,
  typesOf,
  writtenType,
} from '../client/queue';
import { newExampleFile } from '../disk/starter';
import { EXAMPLE } from './queue-example';
import { nth } from '../../../../../core/platform/present';

test('the header gives the title and the three fields', () => {
  const queue = readQueue(EXAMPLE);
  assert.equal(queue.title, 'Next for the agent');
  assert.deepEqual(
    queue.fields.map(field => [field.name, field.known, field.value]),
    [
      ['Description', true, 'What we ask the agent next on the Atlas Platform.'],
      ['Target', true, 'Claude Code in etalii.adp.ide.plicea'],
      ['Preamble', true, 'Work on these one after another; open one pull request for each.'],
    ],
  );
});

test('the list gives each entry with its state, type and prompt', () => {
  const queue = readQueue(EXAMPLE);
  assert.deepEqual(
    queue.entries.map(entry => [entry.state, entry.type]),
    [
      ['processed', 'Fix'],
      ['processing', 'Docs'],
      ['prepared', 'Feature'],
      ['prepared', ''],
    ],
  );
  assert.equal(
    nth(queue.entries, 2).prompt,
    "Add a filter to the outage map:\n\n- by region\n- by severity\n\n```ts\nfilter({ region: 'North' })\n```",
  );
  assert.equal(nth(queue.entries, 3).prompt, 'A prompt without a type.');
  assert.deepEqual(typesOf(queue), ['Fix', 'Docs', 'Feature']);
});

test('an entry written again as it was read gives the same lines', () => {
  const queue = readQueue(EXAMPLE);
  for (const entry of queue.entries) {
    assert.deepEqual(entryLines(entry), queue.lines.slice(entry.from, entry.end), `entry ${entry.at}`);
  }
});

test('a change of an entry writes only its lines', () => {
  const changed = changedEntry(EXAMPLE, 1, { state: 'processed' });
  const before = EXAMPLE.split('\n');
  const after = changed.split('\n');
  assert.equal(after.length, before.length);
  const differ = before.map((line, i) => (line === after[i] ? -1 : i)).filter(i => i >= 0);
  assert.deepEqual(differ, [before.indexOf('- [ ] **Docs** (processing)')]);
  assert.equal(after[nth(differ, 0)], '- [x] **Docs**');
  assert.equal(nth(readQueue(changed).entries, 1).state, 'processed');
});

test('a type is written on one line with what Markdown reads as more escaped, and read back as typed', () => {
  assert.equal(writtenType('a*b_c\\d\ne'), 'a\\*b\\_c\\\\d e');
  const changed = changedEntry(EXAMPLE, 0, { type: 'Bug *fix* _now_' });
  assert.ok(changed.includes('- [x] **Bug \\*fix\\* \\_now\\_**\n'));
  assert.equal(nth(readQueue(changed).entries, 0).type, 'Bug *fix* _now_');
});

test('a prompt of several lines is indented by two spaces, and its empty lines stay empty', () => {
  const changed = changedEntry(EXAMPLE, 3, { prompt: 'One\n\n- two\n  - three' });
  assert.ok(changed.endsWith('- [ ]\n  One\n\n  - two\n    - three\n'));
  assert.equal(nth(readQueue(changed).entries, 3).prompt, 'One\n\n- two\n  - three');
});

test('Set state changes several entries in one text', () => {
  const changed = changedEntries(EXAMPLE, [0, 2, 3], { state: 'processing' });
  assert.deepEqual(
    readQueue(changed).entries.map(entry => entry.state),
    ['processing', 'processing', 'processing', 'processing'],
  );
  assert.ok(changed.includes('- [ ] **Fix** (processing)\n'));
  assert.ok(changed.includes('- [ ] (processing)\n  A prompt without a type.'));
});

test('an entry is added at the end, and before another', () => {
  const end = addedEntry(EXAMPLE, { type: 'Chore', prompt: 'Tidy up.' });
  assert.equal(end.at, 4);
  assert.ok(end.text.endsWith('  A prompt without a type.\n- [ ] **Chore**\n  Tidy up.\n'));
  const before = addedEntry(EXAMPLE, { type: 'First' }, 0);
  assert.equal(before.at, 0);
  assert.deepEqual(
    readQueue(before.text).entries.map(entry => entry.type),
    ['First', 'Fix', 'Docs', 'Feature', ''],
  );
});

test('a queue without the list gets it with its first entry', () => {
  const added = addedEntry('# Plain\n\nSome text.\n', { type: 'T', prompt: 'P' });
  assert.equal(added.text, '# Plain\n\nSome text.\n\n## Prompts\n\n- [ ] **T**\n  P\n');
});

test('a new queue starts empty, and takes its first entry under the list', () => {
  const empty = newExampleFile('Next *up*');
  const queue = readQueue(empty);
  assert.equal(queue.title, 'Next \\*up\\*');
  assert.equal(queue.entries.length, 0);
  assert.ok(empty.startsWith('<!-- ded: 0.2 designer: etalii/prompt-queue -->\n'));
  const added = addedEntry(empty, { prompt: 'Hello' });
  assert.ok(added.text.endsWith('## Prompts\n\n- [ ]\n  Hello\n'));
});

test('entries are removed and moved with their own lines', () => {
  const removed = removedEntries(EXAMPLE, [0, 2]);
  assert.deepEqual(
    readQueue(removed).entries.map(entry => entry.type),
    ['Docs', ''],
  );
  const down = movedEntry(EXAMPLE, 0, 1);
  assert.deepEqual(
    readQueue(down).entries.map(entry => entry.type),
    ['Docs', 'Fix', 'Feature', ''],
  );
  assert.equal(movedEntry(down, 1, -1), EXAMPLE);
  const last = movedEntry(EXAMPLE, 3, -1);
  assert.deepEqual(
    readQueue(last).entries.map(entry => entry.type),
    ['Fix', 'Docs', '', 'Feature'],
  );
  assert.equal(movedEntry(last, 2, 1), EXAMPLE);
  assert.equal(movedEntry(EXAMPLE, 3, 1), EXAMPLE);
});

test('a field is changed, written in several lines, taken out and added', () => {
  const preamble = changedField(EXAMPLE, 'Preamble', 'First line.\nSecond line.');
  assert.ok(preamble.includes('- Preamble: First line.\n  Second line.\n\n## Prompts'));
  assert.equal(fieldOf(readQueue(preamble), 'Preamble'), 'First line.\nSecond line.');
  const gone = changedField(EXAMPLE, 'Target', '');
  assert.ok(!gone.includes('Target'));
  assert.equal(readQueue(gone).fields.length, 2);
  const fresh = changedField(newExampleFile('Q') + '\n', 'Target', 'Claude');
  assert.ok(fresh.includes('-->\n\n- Target: Claude\n\n## Prompts\n'), fresh);
  assert.equal(fieldOf(readQueue(fresh), 'Target'), 'Claude');
  const second = changedField(fresh, 'Description', 'Why');
  assert.ok(second.includes('- Target: Claude\n- Description: Why\n\n## Prompts'));
});

test('the title is changed in its line', () => {
  assert.ok(changedTitle(EXAMPLE, 'Later').includes('etalii/prompt-queue -->\n# Later\n\n'));
});

test('what is no entry is kept as a note, and an unknown field is kept', () => {
  const odd = `# Q\n\n- Owner: Ana\n- Target: X\n\n## Prompts\n\nSome words first.\n- [ ] **A** soon\n  one\n- a plain item\n- [X] **B**\n`;
  const queue = readQueue(odd);
  assert.deepEqual(
    queue.fields.map(field => [field.name, field.known]),
    [
      ['Owner', false],
      ['Target', true],
    ],
  );
  assert.deepEqual(
    queue.rows.map(row => (row.row === 'note' ? `note:${row.text}` : `entry:${row.type}:${row.extra}:${row.state}`)),
    ['note:Some words first.', 'entry:A:soon:prepared', 'note:- a plain item', 'entry:B::processed'],
  );
  /* the kept text stays when the entry is written */
  assert.ok(changedEntry(odd, 0, { state: 'processing' }).includes('- [ ] **A** (processing) soon\n  one\n'));
});

test('a file without a final line ending gets one only where its end is written', () => {
  const open = EXAMPLE.slice(0, -1);
  assert.equal(changedEntry(open, 0, { state: 'prepared' }).endsWith('type.'), true);
  assert.equal(changedEntry(open, 3, { state: 'processed' }).endsWith('type.\n'), true);
});

test('two entries that say the same are told apart', () => {
  const twice = readQueue('## Prompts\n- [ ] **A**\n  x\n- [ ] **A**\n  x\n');
  assert.notEqual(nth(twice.entries, 0).key, nth(twice.entries, 1).key);
});

test('several entries move up and down together, and as far as the top and the bottom let them', () => {
  const types = (text: string): string[] => readQueue(text).entries.map(entry => entry.type || '-');
  const up = movedEntries(EXAMPLE, [1, 3], -1);
  assert.deepEqual(types(up.text), ['Docs', 'Fix', '-', 'Feature']);
  assert.deepEqual(up.ats, [0, 2]);
  const again = movedEntries(up.text, up.ats, -1);
  assert.deepEqual(types(again.text), ['Docs', '-', 'Fix', 'Feature']);
  assert.deepEqual(again.ats, [0, 1]);
  assert.equal(movedEntries(again.text, again.ats, -1).text, again.text);
  const down = movedEntries(EXAMPLE, [0, 1], 1);
  assert.deepEqual(types(down.text), ['Feature', 'Fix', 'Docs', '-']);
  assert.deepEqual(down.ats, [1, 2]);
});

test('entries dragged before another, and after the last, keep their own lines', () => {
  const types = (text: string): string[] => readQueue(text).entries.map(entry => entry.type || '-');
  const before = movedBefore(EXAMPLE, [3, 2], 0);
  assert.deepEqual(types(before.text), ['Feature', '-', 'Fix', 'Docs']);
  assert.deepEqual(before.ats, [0, 1]);
  assert.equal(nth(readQueue(before.text).entries, 0).prompt, nth(readQueue(EXAMPLE).entries, 2).prompt);
  const last = movedBefore(EXAMPLE, [0]);
  assert.deepEqual(types(last.text), ['Docs', 'Feature', '-', 'Fix']);
  assert.ok(last.text.endsWith('- [x] **Fix**\n  Correct the typo on the start page.\n'));
  assert.equal(movedBefore(EXAMPLE, [1], 1).text, EXAMPLE);
});

/* What an SDG evaluation offers the agent (service/agent/agent.ts): the evaluation in words, and functions that each
   answer a new document and leave the one they were given as it was. A quote is held to what the document says, and
   whatever the agent says of a target is proposed until a person accepts it (format/operations.ts). */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { SdgDocument } from '../document';
import { newEmptyFile } from '../disk/starter';
import { AGENT } from '../disk/values';
import { accept, proposedAmong, setVerdict } from '../format/operations';
import { readText } from '../format/reading/text';
import { statesOf, tally, weighed } from '../format/weighing';
import { agent } from '../service/agent/agent';
import { nth, present } from '../../../../../core/platform/present';

const SOURCE = readText(
  'md',
  new TextEncoder().encode(
    '# Plan\n\nWe halve food waste in our stores by 2028. Growers are not part of this plan.\n\n## Energy\n\nEvery store runs on renewable power by 2029.\n\nWe keep the gas ovens of our bakeries.',
  ),
);
const context = { prepared: SOURCE };
const run = (doc: SdgDocument, name: string, args: Record<string, unknown>) =>
  present(
    agent.functions.find(fn => fn.name === name),
    name,
  ).run(doc, args, context);
const changed = (doc: SdgDocument, name: string, args: Record<string, unknown>): SdgDocument =>
  present(run(doc, name, args).document, 'its document');
const started = (): SdgDocument => ({ ...newEmptyFile(), document: 'plan.md' });
const marked = (): SdgDocument =>
  changed(started(), 'mark_passages', {
    passages: [
      { quote: 'We halve food waste', extend: true, name: 'Half the food waste' },
      { quote: 'renewable power by 2029', extend: true },
      { quote: 'We keep the gas ovens of our bakeries.', name: 'Gas ovens' },
    ],
  });

test('the agent reads an evaluation in words, and reads and searches the document it is about', () => {
  const doc = started();
  assert.deepEqual(agent.read(agent.write(doc)), doc);
  assert.match(agent.describe(doc), /plan\.md/);
  const read = run(doc, 'read_document', {});
  assert.equal(read.document, undefined);
  assert.match(read.said, /^Of 5 paragraphs:/);
  assert.match(read.said, /## Energy/);
  assert.match(run(doc, 'find_in_document', { words: 'GAS OVENS' }).said, /gas ovens/);
  assert.match(run(doc, 'find_in_document', { words: 'nuclear' }).said, /does not say "nuclear"/);
  assert.match(run(doc, 'find_targets', { words: 'renewable energy' }).said, /7\.2/);
  assert.throws(() => agent.read('document: 5'), /names a document/);
});

test('the agent marks passages by what the document says, and one it does not say is refused alone', () => {
  const before = started();
  const doc = marked();
  assert.equal(before.passages.length, 0);
  assert.deepEqual(
    doc.passages.map(passage => passage.name),
    ['Half the food waste', 'Every store runs on renewable power by 2029', 'Gas ovens'],
  );
  assert.equal(nth(doc.passages, 0).quote, 'We halve food waste in our stores by 2028.');
  const some = run(doc, 'mark_passages', {
    passages: [{ quote: 'We plant a forest' }, { quote: 'Growers are not part' }],
  });
  assert.equal(present(some.document, 'its document').passages.length, 4);
  assert.match(some.said, /1/);
  /* the same stretch marked again is the passage that is there */
  assert.equal(
    changed(doc, 'mark_passages', { passages: [{ quote: 'We keep the gas ovens of our bakeries.' }] }).passages.length,
    3,
  );
});

test('what the agent says of a target is proposed, and counts as a person accepts it', () => {
  const doc = changed(marked(), 'propose_verdicts', {
    verdicts: [
      {
        passage: 'Half the food waste',
        target: '12.3',
        direction: 'for',
        substance: 'partly',
        reason: 'It halves waste in stores.',
        missing: 'Growers are left out.',
      },
      { passage: 'Gas ovens', target: '7.2', direction: 'against', reason: 'It keeps fossil gas.' },
      { passage: 'Gas ovens', target: '9.4', direction: 'named', reason: 'It only names the ovens.' },
    ],
  });
  assert.equal(doc.verdicts.length, 3);
  assert.equal(
    doc.verdicts.every(verdict => verdict.proposed && verdict.by === AGENT),
    true,
  );
  assert.equal(nth(doc.verdicts, 2).substance, undefined);
  assert.deepEqual(statesOf('7.2', weighed(doc)), ['against']);
  assert.deepEqual(statesOf('1.1', weighed(doc)), ['open']);
  assert.throws(
    () =>
      run(doc, 'propose_verdicts', {
        verdicts: [{ passage: 'Gas ovens', target: '7.9', direction: 'for', reason: 'x' }],
      }),
    /7\.9/,
  );
  assert.match(run(doc, 'list_passages', {}).said, /Gas ovens/);
  /* a person accepts: it is no proposal any more, and says who accepted it */
  const elements = doc.verdicts.map(verdict => `v:${verdict.id}`);
  assert.equal(proposedAmong(doc, elements).length, 3);
  accept(doc, elements, 'Ann');
  assert.equal(proposedAmong(doc, elements).length, 0);
  assert.equal(nth(doc.verdicts, 0).accepted, 'Ann');
  /* and another person who sees the pair differently has a verdict beside it */
  setVerdict(doc, nth(doc.verdicts, 1).passage, '7.2', 'named', { by: 'Ben' });
  assert.equal(doc.verdicts.length, 4);
});

test('a target without a connection is told apart from one nobody weighed, and a tension is between two weighed targets', () => {
  let doc = changed(marked(), 'propose_verdicts', {
    verdicts: [
      { passage: 'Half the food waste', target: '12.3', direction: 'for', reason: 'It halves waste.' },
      { passage: 'Gas ovens', target: '7.2', direction: 'against', reason: 'It keeps fossil gas.' },
    ],
  });
  doc = changed(doc, 'propose_no_connection', { targets: ['14.1', '14.2'] });
  assert.deepEqual(statesOf('14.1', weighed(doc)), ['none']);
  assert.equal(tally(weighed(doc)).open, 169 - 4);
  /* a verdict on it weighs it after all */
  doc = changed(doc, 'propose_verdicts', {
    verdicts: [{ passage: 'Gas ovens', target: '14.1', direction: 'named', reason: 'It names the sea.' }],
  });
  assert.deepEqual(statesOf('14.1', weighed(doc)), ['named']);
  const all = changed(doc, 'propose_no_connection', { all_not_weighed: true });
  assert.equal(tally(weighed(all)).open, 0);
  assert.equal(all.noConnection.length, 169 - 3);
  const tense = changed(doc, 'propose_tensions', {
    tensions: [{ a: '12.3', b: '7.2', score: -2, reason: 'Cooling food longer takes power.' }],
  });
  assert.equal(tense.tensions.length, 1);
  assert.equal(nth(tense.tensions, 0).proposed, true);
  assert.match(run(tense, 'check_evaluation', {}).said, /\w/);
  assert.equal(changed(tense, 'remove_passage', { passage: 'Gas ovens' }).verdicts.length, 1);
});

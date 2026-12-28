/* An OpenMath sheet shared with others (etalii.adp spec 122, part G): it is shared as the text of its file, so what two
   people change at once in different cards both lands, each as the change the designer or the agent made. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formOfSharing } from '../../../../../base/collaborate/0.0.1/service/forms';
import {
  applied,
  changeOf,
  mergedChange,
  sentChange,
  type Shared,
} from '../../../../../ide/ide-collaboration/0.0.1/public';
import { form } from '../../service/collaborate/collaborate';
import { agent } from '../../service/agent/agent';
import { newExampleFile } from '../../disk/starter';
import { notationsOf } from '../../format/notations';
import { readSheet, stepMeaning } from '../../format/sheet';
import { popcornOf } from '../../format/popcorn-of';
import { present } from '../../../../../../core/platform/present';

const run = (text: string, name: string, args: Record<string, unknown>): string =>
  present(
    present(
      agent.functions.find(one => one.name === name),
      'agent.functions.find(one => one.name === name)',
    ).run(text, args).document,
    "present(agent.functions.find(one => one.name === name), '...",
  );

test('two people changing different cards at once both keep what they changed', () => {
  const openmath = formOfSharing(form);
  assert.equal(openmath.kind, 'science-math-openmath');
  const start = openmath.sharedOf(newExampleFile());
  assert.equal(openmath.docOf(start), newExampleFile(), 'the text is shared to the character');
  const hostText = run(newExampleFile(), 'replace_formula', { step: 's1', popcorn: '($y + 1) ^ 2' });
  const guestText = run(newExampleFile(), 'set_step', { step: 's4', why: 'a field axiom' });
  const host = openmath.sharedOf(hostText, start);
  let held: Shared = applied(
    start,
    mergedChange(start, sentChange(changeOf(start, host, openmath.lines), start, openmath.lines), openmath.lines),
    openmath.lines,
  );
  const guest = openmath.sharedOf(guestText, start);
  held = applied(
    held,
    mergedChange(held, sentChange(changeOf(start, guest, openmath.lines), start, openmath.lines), openmath.lines),
    openmath.lines,
  );
  const notations = notationsOf();
  const cards = readSheet(openmath.docOf(held) as string, notations).sheet.cards;
  assert.equal(
    popcornOf(
      stepMeaning(present(present(cards[0], 'cards[0]').steps[0], "present(cards[0], 'cards[0]').steps[0]"), notations)
        .om,
    ),
    '($y + 1)^2',
  );
  assert.equal(
    present(present(cards[1], 'cards[1]').steps[0], "present(cards[1], 'cards[1]').steps[0]").why,
    'a field axiom',
  );
});

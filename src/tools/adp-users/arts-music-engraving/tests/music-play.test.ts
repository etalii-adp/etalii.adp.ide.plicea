/* The preview of how a score sounds (Peter's ask, 2026-12-16): every note of the shown book a tone at its moment, a
   tied note one longer tone, a rest none, and the tempo its marks ask for, by number or by words. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { scoreOfTexts, fromKey } from '../format/edit';
import { eventsOf } from '../model/place';
import { text } from '../model/rational';
import { quartersOf, tonesOf } from '../client/play';

test('the tones of a book: one a note, a chord its notes, a tie one longer tone, a rest none', () => {
  const score = scoreOfTexts(new Map([['', "\\relative c' { \\tempo 4 = 120 c4 <e g> r d~ | d2 }"]]));
  const book = score.books[0]!;
  const { tones, tempi, start } = tonesOf(book, []);
  assert.deepEqual(
    tones.map(tone => [text(tone.at), text(tone.length), tone.pitch]),
    [
      ['0', '1/4', 0],
      ['1/4', '1/4', 4],
      ['1/4', '1/4', 7],
      ['3/4', '3/4', 2],
    ],
  );
  assert.deepEqual(
    tempi.map(one => one.quarters),
    [120],
  );
  assert.equal(text(start), '0');
  /* what is marked as it sounds: each note and chord from its start to its end, where it is written; a rest is not */
  const { heard } = tonesOf(book, []);
  assert.deepEqual(
    heard.map(one => [text(one.at), text(one.end)]),
    [
      ['0', '1/4'],
      ['1/4', '1/2'],
      ['3/4', '1'],
      ['1', '3/2'],
    ],
  );
  assert.ok(
    heard.every(one => /^:\d+:\d+$/.test(one.from)),
    'each is where it is written',
  );
  const second = eventsOf(book.scores[0]!.music).filter(event => event.kind === 'chord')[0]!;
  assert.equal(text(tonesOf(book, [fromKey(second)]).start), '1/4', 'from the selected note');
  assert.equal(quartersOf('Allegro molto (2 = 80)'), 160);
  assert.equal(quartersOf('Andante'), 80);
  assert.equal(quartersOf('(4. = 60)'), 90);
  assert.equal(quartersOf('Something'), undefined);
});

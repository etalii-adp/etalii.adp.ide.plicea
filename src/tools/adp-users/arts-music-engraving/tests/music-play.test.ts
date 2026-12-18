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

test('each staff plays as the instrument its name says, a piano where it says none, its dynamics how hard (Peter, 2026-12-17)', () => {
  const score = scoreOfTexts(
    new Map([
      [
        '',
        `<<
  \\new Staff \\with { instrumentName = "Violino I." } \\relative c'' { c4\\p d e\\ff f-> | g-. a\\sfz b c }
  \\new Staff \\with { instrumentName = "Flauto" } \\relative c'' { c1 }
  \\new PianoStaff \\with { instrumentName = "Pianoforte" } << \\new Staff { c'1 } \\new Staff { \\clef bass c1 } >>
  \\new Staff { c'1 }
>>`,
      ],
    ]),
  );
  const { tones } = tonesOf(score.books[0]!, []);
  const violin = tones.filter(tone => tone.program === 40);
  assert.deepEqual(
    violin.map(tone => tone.velocity),
    [55, 55, 110, 125, 110, 112, 110, 110],
    'p, then ff, an accent louder, sfz for its note alone',
  );
  assert.deepEqual(
    violin.map(tone => tone.held),
    [1, 1, 1, 1, 0.5, 1, 1, 1],
    'a staccato note sounds half its length',
  );
  assert.equal(tones.filter(tone => tone.program === 73).length, 1, 'the flute');
  assert.equal(tones.filter(tone => tone.program === 0).length, 3, 'both staves of the piano, and the unnamed staff');
});

test('a band is heard: drums at their keys of General MIDI, guitars and a bass guitar as their names and midiInstrument say', () => {
  const score = scoreOfTexts(
    new Map([
      [
        '',
        String.raw`\score { <<
  \new Staff \with { instrumentName = "Lead" midiInstrument = "distorted guitar" } { \clef "treble_8" e4 }
  \new Staff \with { instrumentName = "Electric Guitar" } { \clef "treble_8" a4 }
  \new Staff \with { instrumentName = "Bass" } { \clef "bass_8" e,4 }
  \new DrumStaff \with { instrumentName = "Drums" } \drummode { <bd hh>4 }
>> }`,
      ],
    ]),
  );
  const { tones } = tonesOf(score.books[0]!, []);
  assert.deepEqual(tones.map(tone => [tone.drum ?? tone.program]).sort(), [[27], [30], [33], [36], [42]].sort());
  /* a staff named only Bass is a singer where no band plays */
  const choir = scoreOfTexts(new Map([['', String.raw`\new Staff \with { instrumentName = "Bass" } { c4 }`]]));
  assert.equal(tonesOf(choir.books[0]!, []).tones[0]!.program, 52);
});

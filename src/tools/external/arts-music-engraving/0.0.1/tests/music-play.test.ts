/* The preview of how a score sounds (Peter's ask, 2026-12-16): every note of the shown book a tone at its moment, a
   tied note one longer tone, a rest none, and the tempo its marks ask for, by number or by words. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { scoreOfTexts, fromKey } from '../format/reading/settled';
import { eventsOf } from '../format/place-score';
import { text } from '../format/rational';
import { quartersOf } from '../client/sound/tone';
import { tonesOf } from '../client/sound/tones-of';
import { present } from '../../../../../core/platform/present';

test('the tones of a book: one a note, a chord its notes, a tie one longer tone, a rest none', () => {
  const score = scoreOfTexts(new Map([['', "\\relative c' { \\tempo 4 = 120 c4 <e g> r d~ | d2 }"]]));
  const book = present(score.books[0], 'score.books[0]');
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
  const second = present(
    eventsOf(present(book.scores[0], 'book.scores[0]').music).filter(event => event.kind === 'chord')[0],
    "eventsOf(present(book.scores[0], 'book.scores[0]').music)...",
  );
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
  const { tones } = tonesOf(present(score.books[0], 'score.books[0]'), []);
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
  const { tones } = tonesOf(present(score.books[0], 'score.books[0]'), []);
  assert.deepEqual(tones.map(tone => [tone.drum ?? tone.program]).sort(), [[27], [30], [33], [36], [42]].sort());
  /* a staff named only Bass is a singer where no band plays */
  const choir = scoreOfTexts(new Map([['', String.raw`\new Staff \with { instrumentName = "Bass" } { c4 }`]]));
  assert.equal(
    present(
      tonesOf(present(choir.books[0], 'choir.books[0]'), []).tones[0],
      "tonesOf(present(choir.books[0], 'choir.books[0]'), []).to...",
    ).program,
    52,
  );
});

/* the tones of a score as written in a file: when each starts in quarters, and its pitch */
const played = (text: string) => {
  const score = scoreOfTexts(new Map([['', text]]));
  return tonesOf(present(score.books[0], 'score.books[0]'), []).tones;
};

test('repeats are played as often as they say, each time with its ending, and \\unfoldRepeats too (Peter, 2026-12-18)', () => {
  assert.deepEqual(
    played(String.raw`{ \repeat volta 2 { c'4 d' } \alternative { { e'2 } { f'2 } } g'1 }`).map(tone => tone.pitch),
    [0, 2, 4, 0, 2, 5, 7],
  );
  assert.deepEqual(
    played(String.raw`{ c'4 \repeat volta 3 { d'4 } e'4 }`).map(tone => tone.pitch),
    [0, 2, 2, 2, 4],
  );
  assert.deepEqual(
    played(String.raw`\unfoldRepeats { \repeat volta 2 { c'2 } }`).map(tone => [text(tone.at), tone.pitch]),
    [
      ['0', 0],
      ['1/2', 0],
    ],
  );
  /* a score only heard, as LilyPond's \midi of the same music written out, is neither drawn nor played twice */
  const both = scoreOfTexts(
    new Map([
      [
        '',
        String.raw`\score { { \repeat volta 2 { c'1 } } \layout { } } \score { \unfoldRepeats { \repeat volta 2 { c'1 } } \midi { } }`,
      ],
    ]),
  );
  assert.equal(present(both.books[0], 'both.books[0]').scores.length, 1);
  assert.equal(tonesOf(present(both.books[0], 'both.books[0]'), []).tones.length, 2);
});

test('chord names play their chords softly, a tablature staff plays as a guitar, and a transposing instrument at the pitch it sounds (Peter, 2026-12-18)', () => {
  const chords = played(String.raw`\new ChordNames \chordmode { c1 a:m7 g/b }`);
  assert.deepEqual(
    [0, 1, 2].map(bar => chords.filter(tone => text(tone.at) === String(bar)).map(tone => tone.pitch)),
    [
      [-12, -8, -5],
      [-3, 0, 4, 7],
      [-13, -5, 2],
    ],
  );
  assert.ok(chords.every(tone => tone.velocity < 70));
  const tab = played(String.raw`\new TabStaff { e,4 a, }`);
  assert.deepEqual(
    tab.map(tone => [tone.program, tone.pitch]),
    [
      [24, -20],
      [24, -15],
    ],
  );
  const clarinet = played(
    String.raw`\new Staff \with { instrumentName = "Clarinet in B♭" } { \transposition bes d''4 }`,
  );
  assert.deepEqual(
    clarinet.map(tone => tone.pitch),
    [12],
  );
});

test('the sustain pedal holds the notes of both staves of a piano until it comes up, and hairpins swell and fade (Peter, 2026-12-18)', () => {
  const piano = played(
    String.raw`\new PianoStaff << \new Staff { c'4\sustainOn d' e' f'\sustainOff g'1 } \new Staff { \clef bass c4 r2. r1 } >>`,
  );
  const lengths = Object.fromEntries(piano.map(tone => [tone.pitch, text(tone.length)]));
  assert.deepEqual(lengths, { [-12]: '3/4', 0: '3/4', 2: '1/2', 4: '1/4', 5: '1/4', 7: '1' });
  const swell = played(String.raw`{ c'4\p\< d' e' f' g'1\f a'4\> b' c'' d''\! e''1 }`).map(tone => tone.velocity);
  assert.ok(
    present(swell[0], 'swell[0]') < present(swell[1], 'swell[1]') &&
      present(swell[1], 'swell[1]') < present(swell[2], 'swell[2]') &&
      present(swell[2], 'swell[2]') < present(swell[3], 'swell[3]') &&
      present(swell[3], 'swell[3]') < present(swell[4], 'swell[4]'),
    swell.join(','),
  );
  assert.ok(
    present(swell[5], 'swell[5]') > present(swell[6], 'swell[6]') &&
      present(swell[6], 'swell[6]') > present(swell[7], 'swell[7]') &&
      present(swell[7], 'swell[7]') > present(swell[8], 'swell[8]'),
    swell.join(','),
  );
  assert.equal(swell[9], swell[8]);
});

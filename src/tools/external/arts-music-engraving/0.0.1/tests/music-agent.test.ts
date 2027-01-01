/* What a score offers the agent (etalii.adp spec 120, FR-050, contracts/agent.md): it reads the score and its bars as
   the functions name them, and every function changes the text only where it says, through the edits the designer
   makes; a mistake in what was asked is refused with why. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newExampleFile } from '../disk/starter';
import { agent } from '../service/agent/agent';
import { items } from '../service/items/items';
import { present } from '../../../../../core/platform/present';

const run = (doc: string, name: string, args: Record<string, unknown>) => {
  const one = agent.functions.find(fn => fn.name === name);
  assert.ok(one, name);
  return one.run(doc, args);
};
const SCORE = String.raw`\version "2.24.0"
\header { title = "Song" }
\score {
  \new Staff \with { instrumentName = "Flute" } \relative c'' { \key g \major \time 3/4 g4 a b | c2. | }
}
`;

test('the agent reads the staves and the bars as its functions name them', () => {
  const read = run(SCORE, 'read_score', {}).said;
  assert.match(read, /Staff 1: Flute; clef treble, key g major, time 3\/4/);
  const bars = run(SCORE, 'read_bars', { staff: 1, from: 1, to: 2 }).said;
  assert.match(bars, /Bar 1:\n {2}1\. g4 4 \(line 4\)\n {2}2\. a4 4/);
  assert.match(bars, /Bar 2:\n {2}1\. c5 2\./);
  assert.throws(() => run(SCORE, 'read_bars', { staff: 7, from: 1 }), /There is no staff 7. The staves are: 1 Flute/);
});

test('the agent changes notes, marks and headers where it says, and nothing else', () => {
  const pitch = run(SCORE, 'set_note', {
    staff: 1,
    at: { bar: 1, index: 2 },
    field: 'pitch',
    pitches: [{ step: 'f', alter: 1, octave: 4 }],
  });
  assert.match(present(pitch.document, 'pitch.document'), /g4 fis b \|/);
  const duration = run(SCORE, 'set_note', { staff: 1, at: { bar: 1, index: 3 }, field: 'duration', duration: 8 });
  assert.match(present(duration.document, 'duration.document'), /g4 a b8 \|/);
  assert.match(duration.said, /caused/, 'a bar that no longer adds up is said');
  const added = run(SCORE, 'add_notes', {
    staff: 1,
    after: { bar: 2, index: 1 },
    notes: [{ pitches: [{ step: 'd', octave: 5 }], duration: 4 }, { duration: 4 }],
  });
  assert.match(present(added.document, 'added.document'), /c2\. d4 r4 \|/);
  const dynamic = run(SCORE, 'add_mark', { staff: 1, from: { bar: 1, index: 1 }, mark: 'dynamic', value: 'mf' });
  assert.match(present(dynamic.document, 'dynamic.document'), /g4\\mf a b/);
  const slur = run(SCORE, 'add_mark', {
    staff: 1,
    from: { bar: 1, index: 1 },
    to: { bar: 1, index: 3 },
    mark: 'slur',
  });
  assert.match(present(slur.document, 'slur.document'), /g4\( a b\)/);
  const hairpin = run(SCORE, 'add_mark', {
    staff: 1,
    from: { bar: 1, index: 1 },
    to: { bar: 2, index: 1 },
    mark: 'hairpin',
    value: 'crescendo',
  });
  assert.match(present(hairpin.document, 'hairpin.document'), /g4\\< a b \| c2\.\\!/);
  const up = run(SCORE, 'transpose_bars', { from: 1, to: 1, steps: 1 });
  assert.match(
    present(up.document, 'up.document'),
    /a4 b c \| c2\./,
    'steps of the key, the octaves kept as the relative music reads',
  );
  const rests = run(SCORE, 'remove_notes', {
    staff: 1,
    from: { bar: 1, index: 2 },
    to: { bar: 1, index: 3 },
    what: 'notes',
  });
  assert.match(present(rests.document, 'rests.document'), /g4 r r \|/);
  const sung = run(SCORE, 'set_lyrics', { staff: 1, verse: 1, words: 'Sing a -- long' });
  assert.match(present(sung.document, 'sung.document'), /c2\. \| \} \\addlyrics \{ Sing a -- long \}/);
  assert.throws(() => run(SCORE, 'set_lyrics', { staff: 1, verse: 2, words: 'la' }), /the next is 1/);
  const header = run(SCORE, 'set_header', { field: 'composer', value: 'Anon "the elder"' });
  assert.match(
    present(header.document, 'header.document'),
    /\\header \{ title = "Song"\n {2}composer = "Anon \\"the elder\\""\n\}/,
  );
  const title = run(SCORE, 'set_header', { field: 'title', value: 'Air' });
  assert.match(present(title.document, 'title.document'), /\\header \{ title = "Air" \}/);
  assert.throws(
    () => run(SCORE, 'add_mark', { staff: 1, from: { bar: 1, index: 1 }, mark: 'dynamic', value: 'loud' }),
    /loud is no dynamic here/,
  );
  assert.throws(
    () => run(SCORE, 'set_note', { staff: 1, at: { bar: 1, index: 9 }, field: 'tie', tie: true }),
    /has 3 notes/,
  );
  assert.throws(() => run('{ c4 ', 'read_bars', { staff: 1, from: 1 }), /not whole LilyPond/);
});

test('the books and staves of a score are items to link, known by their places, and a staff renamed takes its name', () => {
  const listed = items.items(SCORE);
  assert.deepEqual(
    listed.map(one => [one.key, one.name, one.path.join('/'), one.what]),
    [
      ['@b.1', 'Song', '', 'Book'],
      ['@b.1.s.1', 'Flute', 'Song', 'Staff'],
    ],
  );
  assert.match(
    present(
      items.update(SCORE, { key: '@b.1.s.1', name: 'Alto "flute"' }),
      "items.update(SCORE, { key: '@b.1.s.1', name: 'Alto \"flute...",
    ),
    /instrumentName = "Alto \\"flute\\""/,
  );
  assert.equal(items.update(SCORE, { key: '@b.1', name: 'Other' }), undefined);
  assert.equal(items.accepts('abc'), false);
});

test('the agent makes a chord of notes and two voices of chords, as the context menu does', () => {
  const chord = run(SCORE, 'group_notes', {
    staff: 1,
    from: { bar: 1, index: 1 },
    to: { bar: 1, index: 3 },
    how: 'chord',
  });
  assert.match(present(chord.document, 'chord.document'), /<g a b>4 \|/);
  const voices = run(present(chord.document, 'chord.document'), 'group_notes', {
    staff: 1,
    from: { bar: 1, index: 1 },
    how: 'voices',
  });
  assert.match(present(voices.document, 'voices.document'), /<< \{ b'?4 \} \\\\ \{ <g,? a>4 \} >> \|/);
  assert.throws(
    () => run(SCORE, 'group_notes', { staff: 1, from: { bar: 1, index: 1 }, how: 'voices' }),
    /chords of two notes/,
  );
});

test("the agent names a staff, sets its clef, a bar's key and time, and places a slur, as the Properties do", () => {
  const staff = run(SCORE, 'set_staff', { staff: 1, instrument: 'Piccolo', short_name: 'Picc.', clef: 'treble_8' });
  assert.match(present(staff.document, 'staff.document'), /instrumentName = "Piccolo"/);
  assert.match(present(staff.document, 'staff.document'), /shortInstrumentName = "Picc."/);
  assert.match(present(staff.document, 'staff.document'), /\\clef "treble_8" g4/);
  const bar = run(SCORE, 'set_bar', {
    staff: 1,
    bar: 2,
    key: { tonic: 'e', mode: 'minor' },
    time: { beats: 6, unit: 8 },
  });
  assert.match(present(bar.document, 'bar.document'), /\| \\key e \\minor \\time 6\/8 c2\. \|/);
  const slurred = run(SCORE, 'add_mark', {
    staff: 1,
    from: { bar: 1, index: 1 },
    to: { bar: 1, index: 3 },
    mark: 'slur',
  });
  const placed = run(present(slurred.document, 'slurred.document'), 'place_mark', {
    staff: 1,
    at: { bar: 1, index: 1 },
    mark: 'slur',
    direction: 'down',
  });
  assert.match(present(placed.document, 'placed.document'), /g4_\( a b\)/);
  assert.throws(() => run(SCORE, 'set_bar', { staff: 1, bar: 1 }), /Give key or time/);
});

test('the agent fills a new, empty score: notes without after go to the end of the staff, in place of its empty time', () => {
  const blank = newExampleFile();
  assert.throws(
    () => run(blank, 'add_notes', { staff: 1, after: { bar: 1, index: 1 }, notes: [{ duration: 4 }] }),
    /no notes or rests yet: leave out after/,
  );
  const one = run(blank, 'add_notes', {
    staff: 1,
    notes: [{ pitches: [{ step: 'c', octave: 4 }], duration: 4 }],
  });
  assert.match(one.said, /Added 1 at the end of/);
  assert.match(present(one.document, 'one.document'), /c'4 s2\./);
  const more = run(present(one.document, 'one.document'), 'add_notes', {
    staff: 1,
    notes: [
      {
        pitches: [
          { step: 'e', octave: 4 },
          { step: 'g', octave: 4 },
        ],
        duration: 2,
      },
      { duration: 4 },
      { pitches: [{ step: 'd', octave: 5 }], duration: 1 },
    ],
  });
  assert.match(present(more.document, 'more.document'), /c'4 <e' g'>2 r4 d''1\n/);
});

test('the agent adds instruments, names them, fills them and takes one out again', () => {
  const viola = run(SCORE, 'add_staff', { instrument: 'Viola', clef: 'alto' });
  assert.match(viola.said, /Added the staff Viola below Flute/);
  assert.match(
    present(viola.document, 'viola.document'),
    /\\new Staff \\with \{ instrumentName = "Viola" \} \{\n {6}\\clef alto \\key g \\major\n {6}s2\. \| s2\. \|/,
  );
  const read = run(present(viola.document, 'viola.document'), 'read_score', {}).said;
  assert.match(read, /Staff 2: Viola; clef alto/);
  const filled = run(present(viola.document, 'viola.document'), 'add_notes', {
    staff: 2,
    notes: [{ pitches: [{ step: 'd', octave: 4 }], duration: 2 }, { duration: 4 }],
  });
  assert.match(present(filled.document, 'filled.document'), /d'2 r4 \| s2\. \|/);
  const named = run(present(filled.document, 'filled.document'), 'set_staff', { staff: 2, short_name: 'Vla.' });
  assert.match(present(named.document, 'named.document'), /shortInstrumentName = "Vla." instrumentName = "Viola"/);
  const cello = run(present(named.document, 'named.document'), 'add_staff', {
    instrument: 'Cello',
    clef: 'bass',
    after: 1,
  });
  assert.match(present(cello.document, 'cello.document'), /"Flute"[^]*"Cello"[^]*"Viola"/);
  const removed = run(present(cello.document, 'cello.document'), 'remove_staff', { staff: 2 });
  assert.equal(removed.document, named.document);
  assert.throws(() => run(SCORE, 'remove_staff', { staff: 1 }), /keeps its last staff/);
  assert.throws(() => run(SCORE, 'add_staff', { instrument: 'Tuba', clef: 'nonsense' }), /clef is one of/);
});

test('the agent adds a guitar and drums, and fills the drums by their names (Peter, 2026-12-18)', () => {
  const guitar = run(SCORE, 'add_staff', { instrument: 'Electric Guitar', clef: 'treble_8' });
  const drums = run(present(guitar.document, 'guitar.document'), 'add_staff', {
    instrument: 'Drums',
    clef: 'percussion',
  });
  assert.match(
    present(drums.document, 'drums.document'),
    /\\new DrumStaff \\with \{ instrumentName = "Drums" \} \\drummode \{/,
  );
  const beat = run(present(drums.document, 'drums.document'), 'add_notes', {
    staff: 3,
    notes: [
      { drums: ['bd', 'hihat'], duration: 4 },
      { drums: ['sn'], duration: 4 },
      { drums: ['cymc'], duration: 4 },
    ],
  });
  assert.match(present(beat.document, 'beat.document'), /\\drummode \{\n {6}<bd hh>4 sn4 cymc4 \|/);
  const bars = run(present(beat.document, 'beat.document'), 'read_bars', { staff: 3, from: 1, to: 1 }).said;
  assert.match(bars, /1\. bd \+ hh 4 [^]*2\. sn 4 [^]*3\. cymc 4 /);
  const changed = run(present(beat.document, 'beat.document'), 'set_note', {
    staff: 3,
    at: { bar: 1, index: 2 },
    field: 'pitch',
    drums: ['tomh'],
  });
  assert.match(present(changed.document, 'changed.document'), /<bd hh>4 tomh4 cymc4/);
  assert.throws(
    () =>
      run(present(beat.document, 'beat.document'), 'add_notes', {
        staff: 2,
        notes: [{ drums: ['sn'], duration: 4 }],
      }),
    /no staff of drums/,
  );
  assert.throws(
    () =>
      run(present(beat.document, 'beat.document'), 'add_notes', {
        staff: 3,
        notes: [{ drums: ['kazoo'], duration: 4 }],
      }),
    /kazoo is no drum/,
  );
});

test('the agent reads and writes whole parts as LilyPond in absolute pitches (Peter, 2026-12-18)', () => {
  const read = run(SCORE, 'read_music', { staff: 1 }).said;
  assert.match(read, /Staff 1 Flute, voice 1 of 1, bars 1 to 2; pitch names in nederlands/);
  assert.match(read, /% bar 1\n\\key g \\major \\time 3\/4 g'4 a'4 b'4 \|\n% bar 2\nc''2\. \|/);
  /* one bar written over in a relative voice keeps its pitches, and the bar after keeps its own */
  const bar = run(SCORE, 'write_music', { staff: 1, from: 1, to: 1, music: "d'8 e' fis'4 <g' b'>4\\f" });
  assert.match(present(bar.document, 'bar.document'), /\\absolute \{ d'8 e' fis'4 <g' b'>4\\f \} \| c'?'?2\. \|/);
  assert.match(
    run(present(bar.document, 'bar.document'), 'read_music', { staff: 1 }).said,
    /d'8 e'8 fis'4 <g' b'>4\\f \|\n% bar 2\nc''2\. \|/,
  );
  /* what read_music gives, written again, changes nothing that is heard or seen */
  const again = run(SCORE, 'write_music', { staff: 1, music: "\\key g \\major \\time 3/4 g'4 a'4 b'4 | c''2. |" });
  assert.match(
    run(present(again.document, 'again.document'), 'read_music', { staff: 1 }).said,
    /g'4 a'4 b'4 \|\n% bar 2\nc''2\. \|/,
  );
  assert.match(
    run(SCORE, 'write_music', { staff: 1, from: 2, to: 2, music: "c''2" }).said,
    /a quarter|1\/4 whole notes shorter/,
  );
  assert.throws(() => run(SCORE, 'write_music', { staff: 1, music: "c'4 {" }), /not whole LilyPond/);
  assert.throws(() => run(SCORE, 'write_music', { staff: 2, music: "c'4" }), /There is no staff 2/);
});

test('the agent adds a band, each part in one call (Peter, 2026-12-18)', () => {
  const guitar = run(SCORE, 'add_part', {
    instrument: 'Electric Guitar',
    clef: 'treble_8',
    music: "<g b d'>2. | <c e g c'>2. |",
  });
  assert.match(guitar.said, /Added the staff Electric Guitar below Flute\. Wrote bars 1 to 2 of Electric Guitar\./);
  const drums = run(present(guitar.document, 'guitar.document'), 'add_part', {
    instrument: 'Drums',
    clef: 'percussion',
    music: '<bd hh>4 sn hh | <bd cymc>2. |',
  });
  assert.match(present(drums.document, 'drums.document'), /\\drummode \{\n {6}<bd hh>4 sn hh \| <bd cymc>2\. \|/);
  const read = run(present(drums.document, 'drums.document'), 'read_score', {}).said;
  assert.match(read, /Staff 2: Electric Guitar; clef treble_8/);
  assert.match(read, /Staff 3: Drums/);
  assert.doesNotMatch(read, /Problems/);
  assert.match(
    run(present(drums.document, 'drums.document'), 'read_music', { staff: 2 }).said,
    /<g b d'>2\. \|\n% bar 2\n<c e g c'>2\. \|/,
  );
  assert.match(
    run(present(drums.document, 'drums.document'), 'read_music', { staff: 3 }).said,
    /drums by their names:\n% bar 1\n<bd hh>4 sn4 hh4 \|/,
  );
});

test('a short band song is written from a new score in seven calls, well within what one answer may call', () => {
  const calls: Array<[string, Record<string, unknown>]> = [
    ['set_header', { field: 'title', value: 'Harbour Lights' }],
    ['set_staff', { staff: 1, instrument: 'Vocals' }],
    ['write_music', { staff: 1, music: "e'4 g' a'2 | g'4 e' d'2 | e'4 g' a' c'' | b'1 |" }],
    ['set_lyrics', { staff: 1, verse: 1, words: 'Lights on the har -- bour, call me home a -- gain to -- night' }],
    [
      'add_part',
      {
        instrument: 'Electric Guitar',
        clef: 'treble_8',
        music: "<e b e'>1 | <g d' g'>1 | <a e' a'>1 | <b fis' b'>1 |",
      },
    ],
    [
      'add_part',
      {
        instrument: 'Bass Guitar',
        clef: 'bass_8',
        music: 'e,4 e, e, e, | g,4 g, g, g, | a,4 a, a, a, | b,4 b, b, b, |',
      },
    ],
    [
      'add_part',
      {
        instrument: 'Drums',
        clef: 'percussion',
        music: '<bd hh>8 hh <sn hh> hh <bd hh> <bd hh> <sn hh> hh | '.repeat(4),
      },
    ],
  ];
  let doc = newExampleFile();
  for (const [name, args] of calls) {
    doc = run(doc, name, args).document ?? doc;
  }
  const read = run(doc, 'read_score', {}).said;
  assert.match(read, /4 bars/);
  assert.match(read, /Staff 1: Vocals[^]*Staff 2: Electric Guitar[^]*Staff 3: Bass Guitar[^]*Staff 4: Drums/);
  assert.doesNotMatch(read, /Problems/);
  /* the words stay with the voice they are sung to as instruments are added, and no bar check is written twice */
  assert.match(doc, /\} \\addlyrics \{ Lights[^}]*\}\n\s*\\new Staff/);
  assert.doesNotMatch(doc, />>\s*\\addlyrics|\|\s*\|/);
});

test('a field of the header is replaced whole, whatever its value is', () => {
  const markup = String.raw`\version "2.24.0"
\header {
  % \header { title = "No" }
  title = "Song"
  copyright = \markup { \column { \line { "a }" \bold { b } } } \override #'(x . 1) { c } }
  "opus" = -3.5\mm  tagline = ##f
}
{ c'4 }
`;
  const set = (field: string, value: string) => run(markup, 'set_header', { field, value }).document ?? '';
  assert.equal(
    set('copyright', 'Free'),
    markup.replace(/copyright = .*/, 'copyright = "Free"'),
    'a markup with groups in groups',
  );
  assert.equal(set('copyright', ''), markup.replace(/\n {2}copyright = .*/, ''));
  assert.equal(set('opus', 'Op. 1'), markup.replace(/"opus" = -3.5\\mm/, 'opus = "Op. 1"'));
  assert.equal(set('title', 'Air'), markup.replace('title = "Song"', 'title = "Air"'), 'not the one in a comment');
});

test('a syllable with a figure in it is a syllable, and no length', () => {
  const sung = run(SCORE, 'set_lyrics', { staff: 1, verse: 1, words: '5 gold rings now' }).document ?? '';
  assert.match(sung, /\\addlyrics \{ "5" gold rings now \}/);
  const again = run(sung, 'set_lyrics', { staff: 1, verse: 1, words: '4 call -- ing birds' }).document ?? '';
  assert.match(again, /\{ "4" call -- ing birds \}/);
});

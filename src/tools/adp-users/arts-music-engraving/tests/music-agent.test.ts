/* What a score offers the agent (etalii.adp spec 120, FR-050, contracts/agent.md): it reads the score and its bars as
   the functions name them, and every function changes the text only where it says, through the edits the designer
   makes; a mistake in what was asked is refused with why. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { starter } from '../disk/starter';
import { agent } from '../service/agent/agent';
import { items } from '../service/items/items';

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
  const bars = run(SCORE, 'read_bars', { staff: 'flute', from: 1, to: 2 }).said;
  assert.match(bars, /Bar 1:\n {2}1\. g4 4 \(line 4\)\n {2}2\. a4 4/);
  assert.match(bars, /Bar 2:\n {2}1\. c5 2\./);
  assert.throws(
    () => run(SCORE, 'read_bars', { staff: 'Oboe', from: 1 }),
    /No staff is "Oboe". The staves are: 1 Flute/,
  );
});

test('the agent changes notes, marks and headers where it says, and nothing else', () => {
  const pitch = run(SCORE, 'set_note', {
    staff: '1',
    at: { bar: 1, index: 2 },
    field: 'pitch',
    pitches: [{ step: 'f', alter: 1, octave: 4 }],
  });
  assert.match(pitch.document!, /g4 fis b \|/);
  const duration = run(SCORE, 'set_note', { staff: '1', at: { bar: 1, index: 3 }, field: 'duration', duration: '8' });
  assert.match(duration.document!, /g4 a b8 \|/);
  assert.match(duration.said, /caused/, 'a bar that no longer adds up is said');
  const added = run(SCORE, 'insert_notes', {
    staff: '1',
    after: { bar: 2, index: 1 },
    notes: [{ pitches: [{ step: 'd', octave: 5 }], duration: '4' }, { duration: '4' }],
  });
  assert.match(added.document!, /c2\. d4 r4 \|/);
  const dynamic = run(SCORE, 'add_mark', { staff: '1', from: { bar: 1, index: 1 }, mark: 'dynamic', value: 'mf' });
  assert.match(dynamic.document!, /g4\\mf a b/);
  const slur = run(SCORE, 'add_mark', {
    staff: '1',
    from: { bar: 1, index: 1 },
    to: { bar: 1, index: 3 },
    mark: 'slur',
  });
  assert.match(slur.document!, /g4\( a b\)/);
  const hairpin = run(SCORE, 'add_mark', {
    staff: '1',
    from: { bar: 1, index: 1 },
    to: { bar: 2, index: 1 },
    mark: 'hairpin',
    value: 'crescendo',
  });
  assert.match(hairpin.document!, /g4\\< a b \| c2\.\\!/);
  const up = run(SCORE, 'transpose', { from: 1, to: 1, steps: 1 });
  assert.match(up.document!, /a4 b c \| c2\./, 'steps of the key, the octaves kept as the relative music reads');
  const rests = run(SCORE, 'remove', {
    staff: '1',
    from: { bar: 1, index: 2 },
    to: { bar: 1, index: 3 },
    what: 'notes',
  });
  assert.match(rests.document!, /g4 r r \|/);
  const sung = run(SCORE, 'set_lyrics', { staff: 'Flute', verse: 1, words: 'Sing a -- long' });
  assert.match(sung.document!, /c2\. \| \} \\addlyrics \{ Sing a -- long \}/);
  assert.throws(() => run(SCORE, 'set_lyrics', { staff: '1', verse: 2, words: 'la' }), /the next is 1/);
  const header = run(SCORE, 'set_header', { field: 'composer', value: 'Anon "the elder"' });
  assert.match(header.document!, /\\header \{ title = "Song"\n {2}composer = "Anon \\"the elder\\""\n\}/);
  const title = run(SCORE, 'set_header', { field: 'title', value: 'Air' });
  assert.match(title.document!, /\\header \{ title = "Air" \}/);
  assert.throws(
    () => run(SCORE, 'add_mark', { staff: '1', from: { bar: 1, index: 1 }, mark: 'dynamic', value: 'loud' }),
    /loud is no dynamic here/,
  );
  assert.throws(
    () => run(SCORE, 'set_note', { staff: '1', at: { bar: 1, index: 9 }, field: 'tie', tie: true }),
    /has 3 notes/,
  );
  assert.throws(() => run('{ c4 ', 'read_bars', { staff: '1', from: 1 }), /not whole LilyPond/);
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
  assert.match(items.update(SCORE, { key: '@b.1.s.1', name: 'Alto "flute"' })!, /instrumentName = "Alto \\"flute\\""/);
  assert.equal(items.update(SCORE, { key: '@b.1', name: 'Other' }), undefined);
  assert.equal(items.accepts('abc'), false);
});

test('the agent makes a chord of notes and two voices of chords, as the context menu does', () => {
  const chord = run(SCORE, 'group_notes', {
    staff: '1',
    from: { bar: 1, index: 1 },
    to: { bar: 1, index: 3 },
    how: 'chord',
  });
  assert.match(chord.document!, /<g a b>4 \|/);
  const voices = run(chord.document!, 'group_notes', { staff: '1', from: { bar: 1, index: 1 }, how: 'voices' });
  assert.match(voices.document!, /<< \{ b'?4 \} \\\\ \{ <g,? a>4 \} >> \|/);
  assert.throws(
    () => run(SCORE, 'group_notes', { staff: '1', from: { bar: 1, index: 1 }, how: 'voices' }),
    /chords of two notes/,
  );
});

test("the agent names a staff, sets its clef, a bar's key and time, and places a slur, as the Properties do", () => {
  const staff = run(SCORE, 'set_staff', { staff: '1', instrument: 'Piccolo', short_name: 'Picc.', clef: 'treble_8' });
  assert.match(staff.document!, /instrumentName = "Piccolo"/);
  assert.match(staff.document!, /shortInstrumentName = "Picc."/);
  assert.match(staff.document!, /\\clef "treble_8" g4/);
  const bar = run(SCORE, 'set_bar', {
    staff: 'Flute',
    bar: 2,
    key: { tonic: 'e', mode: 'minor' },
    time: { beats: 6, unit: 8 },
  });
  assert.match(bar.document!, /\| \\key e \\minor \\time 6\/8 c2\. \|/);
  const slurred = run(SCORE, 'add_mark', {
    staff: '1',
    from: { bar: 1, index: 1 },
    to: { bar: 1, index: 3 },
    mark: 'slur',
  });
  const placed = run(slurred.document!, 'place_mark', {
    staff: '1',
    at: { bar: 1, index: 1 },
    mark: 'slur',
    direction: 'down',
  });
  assert.match(placed.document!, /g4_\( a b\)/);
  assert.throws(() => run(SCORE, 'set_bar', { staff: '1', bar: 1 }), /Give key or time/);
});

test('the agent fills a new, empty score: notes without after go to the end of the staff, in place of its empty time', () => {
  const blank = starter();
  assert.throws(
    () => run(blank, 'insert_notes', { staff: '1', after: { bar: 1, index: 1 }, notes: [{ duration: '4' }] }),
    /no notes or rests yet: leave out after/,
  );
  const one = run(blank, 'insert_notes', {
    staff: '1',
    notes: [{ pitches: [{ step: 'c', octave: 4 }], duration: '4' }],
  });
  assert.match(one.said, /Added 1 at the end of/);
  assert.match(one.document!, /c'4 s2\./);
  const more = run(one.document!, 'insert_notes', {
    staff: '1',
    notes: [
      {
        pitches: [
          { step: 'e', octave: 4 },
          { step: 'g', octave: 4 },
        ],
        duration: '2',
      },
      { duration: '4' },
      { pitches: [{ step: 'd', octave: 5 }], duration: '1' },
    ],
  });
  assert.match(more.document!, /c'4 <e' g'>2 r4 d''1\n/);
});

test('the agent adds instruments, names them, fills them and takes one out again', () => {
  const viola = run(SCORE, 'add_staff', { instrument: 'Viola', clef: 'alto' });
  assert.match(viola.said, /Added the staff Viola below Flute/);
  assert.match(
    viola.document!,
    /\\new Staff \\with \{ instrumentName = "Viola" \} \{\n {6}\\clef alto \\key g \\major\n {6}s2\. \| s2\. \|/,
  );
  const read = run(viola.document!, 'read_score', {}).said;
  assert.match(read, /Staff 2: Viola; clef alto/);
  const filled = run(viola.document!, 'insert_notes', {
    staff: 'Viola',
    notes: [{ pitches: [{ step: 'd', octave: 4 }], duration: '2' }, { duration: '4' }],
  });
  assert.match(filled.document!, /d'2 r4 \| s2\. \|/);
  const named = run(filled.document!, 'set_staff', { staff: '2', short_name: 'Vla.' });
  assert.match(named.document!, /shortInstrumentName = "Vla." instrumentName = "Viola"/);
  const cello = run(named.document!, 'add_staff', { instrument: 'Cello', clef: 'bass', after: '1' });
  assert.match(cello.document!, /"Flute"[^]*"Cello"[^]*"Viola"/);
  const removed = run(cello.document!, 'remove_staff', { staff: 'Cello' });
  assert.equal(removed.document, named.document);
  assert.throws(() => run(SCORE, 'remove_staff', { staff: '1' }), /keeps its last staff/);
  assert.throws(() => run(SCORE, 'add_staff', { instrument: 'Tuba', clef: 'nonsense' }), /clef is one of/);
});

test('the agent adds a guitar and drums, and fills the drums by their names (Peter, 2026-12-18)', () => {
  const guitar = run(SCORE, 'add_staff', { instrument: 'Electric Guitar', clef: 'treble_8' });
  const drums = run(guitar.document!, 'add_staff', { instrument: 'Drums', clef: 'percussion' });
  assert.match(drums.document!, /\\new DrumStaff \\with \{ instrumentName = "Drums" \} \\drummode \{/);
  const beat = run(drums.document!, 'insert_notes', {
    staff: 'Drums',
    notes: [
      { drums: ['bd', 'hihat'], duration: '4' },
      { drums: ['sn'], duration: '4' },
      { drums: ['cymc'], duration: '4' },
    ],
  });
  assert.match(beat.document!, /\\drummode \{\n {6}<bd hh>4 sn4 cymc4 \|/);
  const bars = run(beat.document!, 'read_bars', { staff: 'Drums', from: 1, to: 1 }).said;
  assert.match(bars, /1\. bd \+ hh 4 [^]*2\. sn 4 [^]*3\. cymc 4 /);
  const changed = run(beat.document!, 'set_note', {
    staff: 'Drums',
    at: { bar: 1, index: 2 },
    field: 'pitch',
    drums: ['tomh'],
  });
  assert.match(changed.document!, /<bd hh>4 tomh4 cymc4/);
  assert.throws(
    () => run(beat.document!, 'insert_notes', { staff: 'Electric Guitar', notes: [{ drums: ['sn'], duration: '4' }] }),
    /no staff of drums/,
  );
  assert.throws(
    () => run(beat.document!, 'insert_notes', { staff: 'Drums', notes: [{ drums: ['kazoo'], duration: '4' }] }),
    /kazoo is no drum/,
  );
});

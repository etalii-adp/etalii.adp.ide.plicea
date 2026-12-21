/* The engraver (etalii.adp spec 120, part E, FR-018, FR-021, research R4): space grows with a note's duration, forced
   breaks are kept, systems are as wide as the paper's line, staves of a system stand in order and far enough apart,
   accidentals follow the key and the bar, beams follow the time signature, and pages fill from the title down. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readScore } from '../format/read';
import { placeScore } from '../model/place';
import { engrave } from '../client/engrave/engrave';
import { sheetOf } from '../client/engrave/paper';
import { engraving, type NoteSign } from '../../../../libraries/library-vexflow/0.0.1/client/public';
import { present } from '../../../../../core/platform/present';

const engraved = async (text: string, files: Record<string, string> = {}) => {
  const score = placeScore(readScore(text, path => files[path]));
  const { bravura } = await engraving();
  return engrave(present(score.books[0], 'score.books[0]'), bravura);
};
const notesOf = (signs: ReadonlyArray<readonly NoteSign[]>) => signs.flat();

test('a longer note takes more space than a shorter one, by LilyPond rule of doubling', async () => {
  const { pages } = await engraved("\\paper { ragged-right = ##t ragged-last = ##t }\n{ c'8 c' c'4 c'2 | c'1 }");
  const notes = notesOf(
    present(
      present(present(pages[0], 'pages[0]').systems[0], "present(pages[0], 'pages[0]').systems[0]").sign.staves[0],
      "present(present(pages[0], 'pages[0]').systems[0], 'presen...",
    ).voices,
  );
  const gaps = notes.slice(1).map((note, index) => note.x - present(notes[index], 'notes[index]').x);
  assert.ok(present(gaps[0], 'gaps[0]') > 0, 'notes stand left to right');
  assert.ok(
    present(gaps[2], 'gaps[2]') > present(gaps[1], 'gaps[1]'),
    `a quarter (${gaps[1]}) takes less than a half (${gaps[2]})`,
  );
  assert.ok(present(gaps[1], 'gaps[1]') > present(gaps[0], 'gaps[0]') * 0.99, 'an eighth takes no more than a quarter');
});

test('a forced break starts a new system, and systems are drawn across the line', async () => {
  const music = Array.from({ length: 12 }, () => "c'4 d' e' f' |").join(' ');
  const { pages, sheet } = await engraved(`{ ${music} \\break ${music} }`);
  const systems = pages.flatMap(page => page.systems);
  assert.ok(
    systems.some(system => system.firstBar === 13),
    `a system starts at bar 13: ${systems.map(s => s.firstBar).join(',')}`,
  );
  const line = sheet.width - sheet.left - sheet.right;
  for (const system of systems.slice(0, -1)) {
    assert.ok(
      Math.abs(system.sign.width - line) < 0.5,
      `system ${system.firstBar} is ${system.sign.width} wide of ${line}`,
    );
  }
});

test('the staves of a system stand in their order, at least a staff distance apart', async () => {
  const { pages } = await engraved(
    "\\new StaffGroup << \\new Staff \\with { instrumentName = \"Violin\" } { c''1 } \\new Staff { \\clef alto c'1 } \\new Staff { \\clef bass c1 } >>",
  );
  const staves = present(present(pages[0], 'pages[0]').systems[0], "present(pages[0], 'pages[0]').systems[0]").sign
    .staves;
  assert.deepEqual(
    staves.map(staff => staff.clef),
    ['treble', 'alto', 'bass'],
  );
  for (let i = 1; i < staves.length; i++) {
    assert.ok(present(staves[i], 'staves[i]').y - present(staves[i - 1], 'staves[i - 1]').y >= 9);
  }
  assert.equal(present(staves[0], 'staves[0]').name, 'Violin');
  assert.deepEqual(
    present(present(pages[0], 'pages[0]').systems[0], "present(pages[0], 'pages[0]').systems[0]").sign.groups?.map(
      group => [group.kind, group.from, group.to],
    ),
    [['bracket', 0, 2]],
  );
});

test('accidentals follow the key and the bar, and a tie carries one on (D major holds f and c sharp)', async () => {
  const { pages } = await engraved("{ \\key d \\major fis'4 f' f' fis' | fis'2 ~ fis'2 | c''4 cis'' cis'' c'' }");
  const notes = notesOf(
    present(
      present(present(pages[0], 'pages[0]').systems[0], "present(pages[0], 'pages[0]').systems[0]").sign.staves[0],
      "present(present(pages[0], 'pages[0]').systems[0], 'presen...",
    ).voices,
  );
  assert.deepEqual(
    notes.map(note => present(note.pitches[0], 'note.pitches[0]').accidental ?? null),
    [null, 0, null, 0.5, null, null, 0, 0.5, null, 0],
  );
  assert.equal(
    present(
      present(present(pages[0], 'pages[0]').systems[0], "present(pages[0], 'pages[0]').systems[0]").sign.staves[0],
      "present(present(pages[0], 'pages[0]').systems[0], 'presen...",
    ).key,
    2,
  );
});

test('eighths are beamed by the beat of their time, and written beams are kept', async () => {
  const { pages } = await engraved(
    "{ \\time 6/8 c''8 d'' e'' f'' g'' a'' | \\time 4/4 c''8 c'' c'' c'' c''8[ c''] c'' c'' }",
  );
  const staff = present(
    present(present(pages[0], 'pages[0]').systems[0], "present(pages[0], 'pages[0]').systems[0]").sign.staves[0],
    "present(present(pages[0], 'pages[0]').systems[0], 'presen...",
  );
  const beams = (staff.spans ?? [])
    .filter(span => span.kind === 'beam')
    .map(span => (span.kind === 'beam' ? span.notes.length : 0));
  assert.deepEqual(beams, [2, 3, 3, 4, 2]);
});

test('the paper of the file decides the page, and its titles stand above the first system', async () => {
  assert.equal(Math.round(sheetOf({ values: {}, staffSize: 20 }).width), Math.round((210 * 72.27) / 25.4 / 5));
  const { pages } = await engraved('\\header { title = "Sonatina" composer = "Anon." }\n{ c\'1 }');
  const titles = present(pages[0], 'pages[0]').titles;
  assert.deepEqual(
    titles.map(title => title.text),
    ['Sonatina', 'Anon.'],
  );
  assert.ok(
    present(present(pages[0], 'pages[0]').systems[0], "present(pages[0], 'pages[0]').systems[0]").y >
      present(titles.at(-1), 'titles.at(-1)').y,
  );
});

test('a long score fills pages one after another, and a page break turns the page', async () => {
  const bars = Array.from({ length: 200 }, (_, index) => (index === 49 ? "c'1 \\pageBreak" : "c'4 d' e' f'")).join(
    ' | ',
  );
  const { pages } = await engraved(`{ ${bars} }`);
  assert.ok(pages.length >= 2);
  assert.equal(
    present(present(pages[1], 'pages[1]').systems[0], "present(pages[1], 'pages[1]').systems[0]").firstBar,
    51,
  );
  const numbers = pages.flatMap(page => page.systems.map(system => system.firstBar));
  assert.deepEqual(
    numbers,
    [...numbers].sort((a, b) => a - b),
  );
});

test("a staff empty in a system is left out of it where the score asks, as LilyPond's \\RemoveEmptyStaves does", async () => {
  const busy = Array.from({ length: 40 }, () => "c''4 d'' e'' f'' |").join(' ');
  const quiet =
    Array.from({ length: 20 }, () => "c'4 d' e' f' |").join(' ') +
    ' ' +
    Array.from({ length: 20 }, () => 'R1 |').join(' ');
  const music = `<< \\new Staff { ${busy} } \\new Staff { ${quiet} } >>`;
  const hidden = (
    await engraved(`\\score { ${music} \\layout { \\context { \\Staff \\RemoveEmptyStaves } } }`)
  ).pages.flatMap(page => page.systems);
  assert.equal(present(hidden[0], 'hidden[0]').sign.staves.length, 2, 'the first system keeps every staff');
  assert.equal(
    present(hidden.at(-1), 'hidden.at(-1)').sign.staves.length,
    1,
    'a later system where the second staff only rests leaves it out',
  );
  const kept = (await engraved(`\\score { ${music} }`)).pages.flatMap(page => page.systems);
  assert.equal(present(kept.at(-1), 'kept.at(-1)').sign.staves.length, 2, 'without it every staff stays');
});

test('drums of \\drummode stand in a percussion clef, cymbals and hi-hats with crossed heads (Peter, 2026-12-18)', async () => {
  const { pages } = await engraved('\\new DrumStaff \\drummode { <bd hh>4 sn cymc hihat }');
  const staff = present(
    present(present(pages[0], 'pages[0]').systems[0], "present(pages[0], 'pages[0]').systems[0]").sign.staves[0],
    "present(present(pages[0], 'pages[0]').systems[0], 'presen...",
  );
  assert.equal(staff.clef, 'percussion');
  const notes = notesOf(staff.voices);
  assert.deepEqual(
    notes.map(note =>
      note.pitches.map(pitch => [pitch.step, pitch.octave, pitch.head ?? null, pitch.accidental ?? null]),
    ),
    [
      [
        [3, 0, null, null],
        [4, 1, 'cross', null],
      ],
      [[0, 1, null, null]],
      [[5, 1, 'cross', null]],
      [[4, 1, 'cross', null]],
    ],
  );
});

test('chord names are words above the music, on a staff of no lines, at the notes they sound with (Peter, 2026-12-18)', async () => {
  const { pages } = await engraved(
    String.raw`<< \new ChordNames \chordmode { c2 a:m7 | g1:7/b | f:maj7 | bes:dim | e:sus4 } \new Staff { c'1 b | a | bes | e' } >>`,
  );
  const [chords, music] = present(present(pages[0], 'pages[0]').systems[0], "present(pages[0], 'pages[0]').systems[0]")
    .sign.staves;
  assert.ok(present(chords, 'chords').bare);
  assert.equal(present(chords, 'chords').clef, undefined);
  assert.deepEqual(
    notesOf(present(chords, 'chords').voices).map(note => note.word),
    ['C', 'Am7', 'G7/B', 'Fmaj7', 'B♭dim', 'Esus4'],
  );
  const notes = notesOf(present(music, 'music').voices);
  assert.equal(
    present(notesOf(present(chords, 'chords').voices)[0], "notesOf(present(chords, 'chords').voices)[0]").x,
    present(notes[0], 'notes[0]').x,
  );
  assert.equal(
    present(notesOf(present(chords, 'chords').voices)[2], "notesOf(present(chords, 'chords').voices)[2]").x,
    present(notes[1], 'notes[1]').x,
  );
});

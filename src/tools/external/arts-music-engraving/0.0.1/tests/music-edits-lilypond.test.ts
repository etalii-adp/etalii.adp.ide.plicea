/* Every edit leaves LilyPond (etalii.adp spec 120, SC-006, T040, T041): each kind of edit that the Toolbox, the
   Properties, the keys and the agent make is applied to a score of relative and absolute music, chords, two voices, an
   included file, lyrics and a header, and LilyPond 2.26 engraves what it leaves without an error. So does a new score
   as it starts. It runs where LILYPOND names LilyPond's program, as the job music-reference of the Build workflow does,
   and is skipped elsewhere. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { addAfter, addDot, makeChord, splitVoices, startOfEmpty, alterBy, typedAfter } from '../format/edit';
import {
  addMark,
  addSlur,
  removeMarks,
  setDuration,
  setPitches,
  toRests,
  transpose,
} from '../format/reading/pitches-and-durations';
import { addStaff, removeStaff } from '../format/staves';
import { fromKey, scoreOfTexts, type Edited, type Texts } from '../format/reading/settled';
import { setClef, setDirection, setKey, setLyrics, setStaffName, setTime } from '../format/reading/staves-and-signs';
import { MARKS } from '../format/marks';
import { eventsOf } from '../format/place-score';
import type { MusicEvent, Staff, StaffGroup } from '../format/types';
import { newExampleFile } from '../disk/starter';
import { agent } from '../service/agent/agent';
import { present } from '../../../../../core/platform/present';

const LILYPOND = process.env.LILYPOND;
const skip = !LILYPOND && 'LILYPOND names no LilyPond';

const SCORE = String.raw`\version "2.24.0"
\header { title = "Edits" composer = "Nobody" }
\include "upper.ily"
lower = \relative c { \clef bass \key g \major \time 3/4 g4 b d | <g, d'>2. | }
\score {
  <<
    \new Staff \with { instrumentName = "Upper" } \new Voice = "tune" \upper
    \new Lyrics \lyricsto "tune" { la la la la la la la }
    \new Staff \with { instrumentName = "Lower" } << { \voiceOne \lower } \new Voice { \voiceTwo s2. | g,2. } >>
  >>
  \layout { }
}
`;
const UPPER = String.raw`upper = \relative c'' { \key g \major \time 3/4 g4 a8 b c4 | d2 r4 | <b d>4 e, fis | g2. | }
`;
const textsOf = (): Texts =>
  new Map([
    ['', SCORE],
    ['upper.ily', UPPER],
  ]);
const music = (texts: Texts): MusicEvent[] =>
  eventsOf(
    present(
      present(scoreOfTexts(texts).books[0], 'scoreOfTexts(texts).books[0]').scores[0],
      "present(scoreOfTexts(texts).books[0], 'scoreOfTexts(texts...",
    ).music,
  ).filter(event => ['note', 'chord', 'rest'].includes(event.kind));
/* the notes, chords and rests by where they are written, the included file's first */
const nth = (texts: Texts, ...indices: number[]): string[] =>
  indices.map(index => fromKey(present(music(texts)[index], 'music(texts)[index]')));

/* the first note of the staff of an instrument */
const firstOn = (texts: Texts, instrument: string): string => {
  const staves = (group: StaffGroup): Staff[] =>
    group.children.flatMap(child => (child.type === 'group' ? staves(child) : [child]));
  const staff = present(
    staves(
      present(
        present(scoreOfTexts(texts).books[0], 'scoreOfTexts(texts).books[0]').scores[0],
        "present(scoreOfTexts(texts).books[0], 'scoreOfTexts(texts...",
      ).music,
    ).find(one => one.instrument === instrument),
    "staves(present(present(scoreOfTexts(texts).books[0], 'sco...",
  );
  return fromKey(
    present(
      staff.voices.flatMap(voice => voice.events).find(event => event.kind === 'note'),
      'staff.voices.flatMap(voice => voice.events).find(event =>...',
    ),
  );
};

/* writes the texts into a folder of their own, has LilyPond engrave the score, and says what it said where it failed */
function engraves(texts: Texts, what: string): void {
  const folder = mkdtempSync(join(tmpdir(), 'music-edit-'));
  try {
    for (const [path, text] of texts) {
      writeFileSync(join(folder, path || 'score.ly'), text);
    }
    const run = spawnSync(present(LILYPOND, 'LILYPOND'), ['-dno-point-and-click', '--svg', '-o', 'out', 'score.ly'], {
      cwd: folder,
      encoding: 'utf8',
    });
    const errors = run.stderr.split('\n').filter(line => line.includes(' error: '));
    assert.ok(run.status === 0 && !errors.length, `${what}: LilyPond says\n${run.stderr}\n${texts.get('')}`);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}
const made = (edited: Edited, what: string): Texts => {
  assert.equal(edited.refused, undefined, `${what}: ${edited.refused}`);
  return present(edited.texts, 'edited.texts');
};

test('the score the edits start from is engraved by LilyPond', { skip }, () => {
  engraves(textsOf(), 'the score');
  engraves(new Map([['', newExampleFile()]]), 'a new score');
  const blank = new Map([['', newExampleFile()]]);
  const first = made(
    addAfter(blank, present(startOfEmpty(blank), 'startOfEmpty(blank)'), { step: 0, alter: 0, octave: 0 }, 3, 1),
    'a first note',
  );
  engraves(first, 'a new score with its first note');
  const second = addStaff(first, undefined, 'Bass', 'bass');
  const two = made(second, 'a second instrument');
  const bass = made(
    addAfter(
      two,
      present(present(second.picked, 'second.picked')[0], "present(second.picked, 'second.picked')[0]"),
      { step: 4, alter: 0, octave: -1 },
      1,
      0,
    ),
    'its first note',
  );
  engraves(bass, 'a new score with two instruments');
});

test('every edit of notes, rests and marks leaves a score LilyPond engraves', { skip }, () => {
  const texts = textsOf();
  const at = (...indices: number[]) => nth(texts, ...indices);
  const edits: Array<[string, () => Edited]> = [
    ['a duration', () => setDuration(texts, at(1), 2, 0)],
    ['a dotted duration of two notes', () => setDuration(texts, at(0, 5), 3, 1)],
    ['a step up', () => transpose(texts, at(2, 3), 1)],
    ['an octave down', () => transpose(texts, at(6), 0, -1)],
    [
      'a chord',
      () =>
        setPitches(texts, present(at(4)[0], 'at(4)[0]'), [
          { step: 0, alter: 0, octave: 1 },
          { step: 2, alter: 0, octave: 1 },
          { step: 4, alter: 0, octave: 1 },
        ]),
    ],
    ['a rest', () => toRests(texts, at(0, 1))],
    ['a slur', () => addSlur(texts, at(1, 3))],
    [
      'marks taken away',
      () => {
        const marked = made(addMark(texts, at(0), '->'), 'an accent');
        return removeMarks(marked, nth(marked, 0));
      },
    ],
    ['a note added', () => addAfter(texts, present(at(3)[0], 'at(3)[0]'), { step: 1, alter: 1, octave: 1 }, 3, 0)],
    ['a rest added', () => addAfter(texts, present(at(7)[0], 'at(7)[0]'), null, 2, 1)],
    ['a note typed', () => typedAfter(texts, present(at(2)[0], 'at(2)[0]'), 5)],
    ['a sharp', () => alterBy(texts, at(2), 1)],
    ['a flat', () => alterBy(texts, at(8), -1)],
    ['a dot', () => addDot(texts, at(1))],
    ['notes made a chord', () => makeChord(texts, at(1, 2, 3))],
    [
      'a chord split into voices',
      () => {
        const joined = made(makeChord(texts, at(1, 2, 3)), 'a chord');
        return splitVoices(joined, nth(joined, 1));
      },
    ],
    /* the upper staff's verse follows its voice from a Lyrics of its own; the lower staff has none until one is added */
    ['a verse written anew', () => setLyrics(texts, firstOn(texts, 'Upper'), 0, 'Sing -- ing all the day __ _ long')],
    ['a verse added', () => setLyrics(texts, firstOn(texts, 'Lower'), 0, 'Low and low -- er')],
    [
      'a second verse added',
      () => {
        const one = made(setLyrics(texts, firstOn(texts, 'Lower'), 0, 'Low and low -- er'), 'a verse');
        return setLyrics(one, firstOn(one, 'Lower'), 1, 'Deep and deep -- er');
      },
    ],
    ['a staff named', () => setStaffName(texts, firstOn(texts, 'Lower'), 'instrument', 'Bass "low"')],
    ['a short name', () => setStaffName(texts, firstOn(texts, 'Upper'), 'short', 'Up.')],
    ['a clef', () => setClef(texts, present(at(1)[0], 'at(1)[0]'), 'alto')],
    [
      'a key from a later bar',
      () => setKey(texts, present(at(4)[0], 'at(4)[0]'), { step: 2, alter: 0, octave: 0 }, 'minor'),
    ],
    ['a time from a later bar', () => setTime(texts, present(at(4)[0], 'at(4)[0]'), 6, 8)],
    [
      'a slur placed below',
      () => {
        const slurred = made(addSlur(texts, at(1, 3)), 'a slur');
        const first = present(music(slurred)[1], 'music(slurred)[1]');
        const slur = present(
          first.marks.find(mark => mark.kind === 'slur'),
          "first.marks.find(mark => mark.kind === 'slur')",
        );
        return setDirection(slurred, fromKey(first), fromKey(slur), 'down');
      },
    ],
    ['an instrument added', () => addStaff(texts, present(at(4)[0], 'at(4)[0]'), 'Cello "solo"', 'bass')],
    ['an instrument added to the upper staff', () => addStaff(texts, present(at(0)[0], 'at(0)[0]'), 'Horn', 'treble')],
    ['drums added', () => addStaff(texts, present(at(4)[0], 'at(4)[0]'), 'Drums', 'percussion')],
    ['a guitar added', () => addStaff(texts, present(at(4)[0], 'at(4)[0]'), 'Electric Guitar', 'treble_8')],
    [
      'drums added and filled',
      () => {
        const drums = addStaff(texts, present(at(4)[0], 'at(4)[0]'), 'Drums', 'percussion');
        const kit = made(drums, 'drums');
        return addAfter(
          kit,
          present(present(drums.picked, 'drums.picked')[0], "present(drums.picked, 'drums.picked')[0]"),
          { step: 4, alter: 0, octave: 1 },
          3,
          0,
        );
      },
    ],
    [
      'an instrument taken out',
      () => {
        const more = made(addStaff(texts, present(at(4)[0], 'at(4)[0]'), 'Cello', 'bass'), 'an instrument');
        return removeStaff(more, present(at(4)[0], 'at(4)[0]'));
      },
    ],
    ...MARKS.map(([written, label]): [string, () => Edited] => [label, () => addMark(texts, at(0, 2), written)]),
  ];
  for (const [what, edit] of edits) {
    engraves(made(edit(), what), what);
  }
});

test("the agent's changes leave a score LilyPond engraves", { skip }, () => {
  const run = (doc: string, name: string, args: Record<string, unknown>): string => {
    const one = agent.functions.find(fn => fn.name === name);
    assert.ok(one, name);
    const done = one.run(doc, args);
    assert.ok(done.document, `${name}: ${done.said}`);
    return done.document;
  };
  const own = String.raw`\version "2.24.0"
\header { title = "Song" }
\score { \new Staff \with { instrumentName = "Flute" } \relative c'' { \key g \major \time 3/4 g4 a b | c2. | } }
`;
  const changes: Array<[string, string, Record<string, unknown>]> = [
    [
      'a pitch',
      'set_note',
      { staff: 1, at: { bar: 1, index: 2 }, field: 'pitch', pitches: [{ step: 'f', alter: 1, octave: 4 }] },
    ],
    ['a duration', 'set_note', { staff: 1, at: { bar: 1, index: 3 }, field: 'duration', duration: 8 }],
    ['a tie', 'set_note', { staff: 1, at: { bar: 1, index: 3 }, field: 'tie', tie: true }],
    [
      'notes inserted',
      'insert_notes',
      {
        staff: 1,
        after: { bar: 2, index: 1 },
        notes: [{ pitches: [{ step: 'd', octave: 5 }], duration: 4 }, { duration: 4 }],
      },
    ],
    ['a dynamic', 'add_mark', { staff: 1, from: { bar: 1, index: 1 }, mark: 'dynamic', value: 'mf' }],
    ['a slur', 'add_mark', { staff: 1, from: { bar: 1, index: 1 }, to: { bar: 1, index: 3 }, mark: 'slur' }],
    [
      'a hairpin',
      'add_mark',
      { staff: 1, from: { bar: 1, index: 1 }, to: { bar: 2, index: 1 }, mark: 'hairpin', value: 'crescendo' },
    ],
    ['bars transposed', 'transpose_bars', { from: 1, to: 2, steps: 2 }],
    [
      'notes removed',
      'remove_notes',
      { staff: 1, from: { bar: 1, index: 2 }, to: { bar: 1, index: 3 }, what: 'notes' },
    ],
    ['lyrics', 'set_lyrics', { staff: 1, verse: 1, words: 'Sing a -- long, sing' }],
    ['a composer', 'set_header', { field: 'composer', value: 'Anon "the elder"' }],
    ['no title', 'set_header', { field: 'title', value: '' }],
    ['notes at the end', 'insert_notes', { staff: 1, notes: [{ duration: 8 }] }],
    ['an instrument', 'add_staff', { instrument: 'Viola', clef: 'alto' }],
    ['a staff', 'set_staff', { staff: 1, instrument: 'Piccolo', short_name: 'Picc.', clef: 'treble_8' }],
    ['a bar', 'set_bar', { staff: 1, bar: 2, key: { tonic: 'e', mode: 'minor' }, time: { beats: 6, unit: 8 } }],
    ['a bar written', 'write_music', { staff: 1, from: 1, to: 1, music: "d'8 e' fis'4( <g' b'>4)\\f" }],
    ['a part written', 'write_music', { staff: 1, music: "\\tuplet 3/2 { g'8 a' b' } c''2 | r4 d''2~ |" }],
    [
      'a guitar added',
      'add_part',
      { instrument: 'Electric Guitar', clef: 'treble_8', music: "<g b d'>2. | <c e g>2. |" },
    ],
    ['drums added', 'add_part', { instrument: 'Drums', clef: 'percussion', music: '<bd hh>4 sn hh | <bd cymc>2. |' }],
  ];
  for (const [what, name, args] of changes) {
    engraves(new Map([['', run(own, name, args)]]), `the agent: ${what}`);
  }
});

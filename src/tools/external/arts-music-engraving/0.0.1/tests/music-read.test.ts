/* How a score of LilyPond is read into the model (etalii.adp spec 120, part C): pitches in every note-name language,
   relative and fixed octaves, durations, included files, variables, voices, lyrics, groups of staves, bars with
   cadenzas, and bar checks that do not add up. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readScore } from '../format/reading/read-score';
import { pitchOf, nameOf, marksOf, semitones } from '../format/pitch';
import { placeScore, voicesOf, eventsOf } from '../format/place-score';
import { text } from '../format/rational';
import type { Score } from '../format/types';
import { present } from '../../../../../core/platform/present';

const scoreOf = (source: string, files: Record<string, string> = {}): Score =>
  placeScore(readScore(source, path => files[path]));
const first = (score: Score) =>
  present(present(score.books[0], 'score.books[0]').scores[0], "present(score.books[0], 'score.books[0]').scores[0]");
const pitches = (score: Score, voice = 0) =>
  present(voicesOf(first(score).music)[voice], 'voicesOf(first(score).music) [voice]')
    .events.filter(e => e.kind === 'note' || e.kind === 'chord')
    .flatMap(e => present(e.notes, 'e.notes').map(n => nameOf(n.pitch, 'nederlands') + marksOf(n.pitch.octave)));

test('note names of every language mean the same pitch', () => {
  const cis = semitones(present(pitchOf('cis', 1, 'nederlands'), "pitchOf('cis', 1, 'nederlands')"));
  assert.equal(semitones(present(pitchOf('cs', 1, 'english'), "pitchOf('cs', 1, 'english')")), cis);
  assert.equal(semitones(present(pitchOf('c-sharp', 1, 'english'), "pitchOf('c-sharp', 1, 'english')")), cis);
  assert.equal(semitones(present(pitchOf('csharp', 1, 'english'), "pitchOf('csharp', 1, 'english')")), cis);
  assert.equal(
    semitones(present(pitchOf('dob', 1, 'italiano'), "pitchOf('dob', 1, 'italiano')")) + 1,
    semitones(present(pitchOf('do', 1, 'italiano'), "pitchOf('do', 1, 'italiano')")),
  );
  assert.equal(
    semitones(present(pitchOf('h', 1, 'deutsch'), "pitchOf('h', 1, 'deutsch')")),
    semitones(present(pitchOf('b', 1, 'nederlands'), "pitchOf('b', 1, 'nederlands')")),
  );
  assert.equal(pitchOf('cis', 1, 'nowhere'), undefined);
});

test('relative octaves follow the note before, and fixed and absolute ones do not', () => {
  assert.deepEqual(pitches(scoreOf("\\relative c' { c4 g' c, f, }")), ["c'", "g'", "c'", 'f']);
  assert.deepEqual(pitches(scoreOf("\\relative { c'4 <e g c> d }")), ["c'", "e'", "g'", "c''", "d'"]);
  assert.deepEqual(pitches(scoreOf("\\fixed c' { c4 g c' }")), ["c'", "g'", "c''"]);
  assert.deepEqual(pitches(scoreOf('{ c4 g c,, }')), ['c', 'g', 'c,,']);
  assert.deepEqual(pitches(scoreOf("\\transpose c d { c'4 fis' }")), ["d'", "gis'"]);
  assert.deepEqual(pitches(scoreOf('\\language "english" { cs\'4 bf }')), ["cis'", 'bes']);
});

test('durations carry over, take dots and scale, and fill bars', () => {
  const score = scoreOf("{ \\time 3/4 c'4. d8 e4 | f2. | \\tuplet 3/2 { g8 a b } c2 | R2.*2 }");
  const events = eventsOf(first(score).music);
  assert.deepEqual(
    events.filter(e => e.kind === 'note').map(e => text(e.length)),
    ['3/8', '1/8', '1/4', '3/4', '1/12', '1/12', '1/12', '1/2'],
  );
  const rest = present(
    events.find(e => e.kind === 'fullBarRest'),
    "events.find(e => e.kind === 'fullBarRest')",
  );
  assert.equal(rest.bars, 2);
  assert.equal(rest.bar, 4);
  assert.equal(first(score).bars.length, 5);
  assert.deepEqual(score.problems, []);
});

test('a bar check that falls inside a bar is a warning, and a cadenza stands between bars', () => {
  const wrong = scoreOf("{ c'4 d e | f g a b }");
  assert.equal(wrong.problems.length, 1);
  assert.match(present(wrong.problems[0], 'wrong.problems[0]').message, /falls 3\/4 of a whole note into bar 1/);
  const cadenza = scoreOf("{ c'1 | \\cadenzaOn c8 d e f g a b c d e \\cadenzaOff | c1 | }");
  assert.deepEqual(cadenza.problems, []);
});

test('included files are read beside the score, and variables carry music between them', () => {
  const files = {
    'parts/notes.ily': 'melody = \\relative c\'\' { c4 b a g }\n\\include "words.ily"',
    'parts/words.ily': 'words = \\lyricmode { la la la la }',
  };
  const score = scoreOf(
    '\\version "2.26.0"\n\\include "parts/notes.ily"\n\\score { << \\new Staff \\new Voice = "v" \\melody \\new Lyrics \\lyricsto "v" \\words >> }',
    files,
  );
  assert.deepEqual(score.files, ['', 'parts/notes.ily', 'parts/words.ily']);
  assert.deepEqual(pitches(score), ["c''", "b'", "a'", "g'"]);
  assert.deepEqual(score.problems, []);
  const staff = present(first(score).music.children[0], 'first(score).music.children[0]');
  assert.ok('lyrics' in staff);
  assert.deepEqual(
    present(staff.lyrics[0], 'staff.lyrics[0]').syllables.map(s => s.text),
    ['la', 'la', 'la', 'la'],
  );
});

test('a file included that is not there and an unknown command are problems, never faults', () => {
  const score = scoreOf('\\include "gone.ily"\n{ c4 \\noSuchCommand d }');
  assert.ok(score.problems.length >= 1);
  assert.deepEqual(pitches(score), ['c', 'd']);
});

test('groups of staves and two voices on one staff', () => {
  const score = scoreOf(
    "\\new PianoStaff << \\new Staff { << { e''2 f'' } \\\\ { c''1 } >> } \\new Staff { \\clef bass c1 } >>",
  );
  const top = first(score).music;
  const music = top.kind === 'PianoStaff' ? top : (top.children[0] as typeof top);
  assert.equal(music.kind, 'PianoStaff');
  const staves = music.children.filter(c => c.type === 'staff');
  assert.equal(staves.length, 2);
  assert.equal(voicesOf(music).filter(v => v.events.some(e => e.kind === 'note')).length, 3);
});

test('books, book parts and several scores keep their order and titles', () => {
  const score = scoreOf(
    '\\book { \\header { title = "One" } \\score { { c1 } } \\score { { d1 } } }\n\\book { \\bookpart { \\header { title = "Two" } \\score { { e1 } } } }',
  );
  assert.deepEqual(
    score.books.map(b => b.title),
    ['One', 'Two'],
  );
  assert.equal(present(score.books[0], 'score.books[0]').scores.length, 2);
  /* scores outside any book are one book, as LilyPond engraves them one after the other on the same pages */
  const loose = scoreOf('\\score { { c1 } \\header { piece = "I" } }\n\\score { { d1 } \\header { piece = "II" } }');
  assert.equal(loose.books.length, 1);
  assert.equal(present(loose.books[0], 'loose.books[0]').scores.length, 2);
  /* what a \layout says of empty staves is kept with the score */
  const hiding = scoreOf('\\score { { c1 } \\layout { \\context { \\Staff \\RemoveEmptyStaves } } }');
  assert.equal(
    present(
      present(hiding.books[0], 'hiding.books[0]').scores[0],
      "present(hiding.books[0], 'hiding.books[0]').scores[0]",
    ).hideEmpty,
    'later',
  );
});

test('a file of parts with no score of its own shows the music of each of its variables as a staff named by it', () => {
  const score = scoreOf(
    "\\include \"global.ily\"\nviolin = \\relative c'' { \\global c4 d e f }\nviola = \\relative c' { \\clef alto c1 }\nwords = \\lyricmode { la la la la }\n",
    { 'global.ily': 'global = { \\time 4/4 }\nother = { g1 }' },
  );
  assert.equal(score.books.length, 1);
  const staves = present(
    present(score.books[0], 'score.books[0]').scores[0],
    "present(score.books[0], 'score.books[0]').scores[0]",
  ).music.children;
  assert.deepEqual(
    staves.map(staff => (staff.type === 'staff' ? staff.instrument : 'group')),
    ['violin', 'viola'],
    'the variables of this file, not of the file it includes, and no lyrics',
  );
  assert.equal(
    eventsOf(
      present(
        present(score.books[0], 'score.books[0]').scores[0],
        "present(score.books[0], 'score.books[0]').scores[0]",
      ).music,
    ).filter(event => event.kind === 'note').length,
    5,
  );
  assert.equal(
    present(
      present(
        scoreOf('violin = { c1 }\n\\score { \\violin }').books[0],
        "scoreOf('violin = { c1 }\\n\\\\score { \\\\violin }').books[0]",
      ).scores[0],
      "present(scoreOf('violin = { c1 }\\n\\\\score { \\\\violin }')....",
    ).music.children.length,
    1,
  );
});

test('a variable whose text did not change is read as it was, and again where what it reads changed', () => {
  /* the variables of another file than the one that changed are those read before */
  const parts = (a: string) => ({ 'a.ily': `a = { ${a} }\n`, 'parts.ily': 'b = { \\a d }\nc = { e }\n' });
  const score = '\\include "a.ily"\n\\include "parts.ily"\n\\score { << \\new Staff \\b \\new Staff \\c >> }';
  const durations = (one: Score) =>
    voicesOf(first(one).music).map(voice => voice.events.map(event => `${event.duration?.log}`).join(' '));
  assert.deepEqual(durations(scoreOf(score, parts("c'2"))), ['1 1', '1']);
  /* b reads a, and c takes the duration a and b leave behind */
  assert.deepEqual(durations(scoreOf(score, parts("c'8"))), ['3 3', '3']);
  assert.deepEqual(pitches(scoreOf(score, parts("g'8"))), ["g'", 'd']);
  assert.deepEqual(durations(scoreOf(score, parts("c'2"))), ['1 1', '1']);
  /* the problems of a variable read before are told every time */
  const wrong = { 'parts.ily': 'a = { c4 | d2 | }\nb = { \\a xyz4 }\n' };
  const problems = () =>
    readScore('\\include "parts.ily"\n{ \\b }', path => (wrong as Record<string, string>)[path]).problems;
  assert.ok(problems().length > 0);
  assert.deepEqual(problems(), problems());
});

test('a clef with an octave mark is read written in quotes or not, as LilyPond reads both', () => {
  const score = scoreOf(String.raw`\new Staff { \clef treble_8 c4 \clef "bass_8" d \clef tenor^15 e }`);
  assert.deepEqual(score.problems, []);
  const staff = present(
    present(present(score.books[0], 'score.books[0]').scores[0], "present(score.books[0], 'score.books[0]').scores[0]")
      .music.children[0],
    "present(present(score.books[0], 'score.books[0]').scores[...",
  );
  assert.ok(staff.type === 'staff');
  assert.deepEqual(
    present(staff.voices[0], 'staff.voices[0]')
      .events.filter(event => event.kind === 'clef')
      .map(event => event.value),
    ['treble_8', 'bass_8', 'tenor^15'],
  );
});

test('drums of \\drummode are read by their names, short and long, a chord of them too, and are no gap', () => {
  const score = scoreOf(
    String.raw`\new DrumStaff << \new DrumVoice \drummode { \voiceOne <cymc hh>8 hihat sn4 } \new DrumVoice \drummode { \voiceTwo bassdrum4 bd } >>`,
  );
  assert.deepEqual(score.problems, []);
  assert.deepEqual(score.gaps, []);
  const staff = present(
    present(present(score.books[0], 'score.books[0]').scores[0], "present(score.books[0], 'score.books[0]').scores[0]")
      .music.children[0],
    "present(present(score.books[0], 'score.books[0]').scores[...",
  );
  assert.ok(staff.type === 'staff' && staff.kind === 'DrumStaff');
  assert.deepEqual(
    staff.voices.map(voice =>
      voice.events
        .filter(event => event.notes)
        .map(event =>
          present(event.notes, 'event.notes')
            .map(note => note.drum)
            .join('+'),
        ),
    ),
    [
      ['cymc+hh', 'hihat', 'sn'],
      ['bassdrum', 'bd'],
    ],
  );
  assert.ok(staff.voices.every(voice => voice.events.every(event => event.drums)));
});

test('chord names are read one by one, each with what follows its colon and a bass after a slash as a note of its own', () => {
  const score = scoreOf(
    String.raw`\new ChordNames { \chordmode { c1 g:7 a2:m7.5- e/gis } \transpose c d \chordmode { c1:sus4/+g } }`,
  );
  assert.deepEqual(score.problems, []);
  const staff = present(
    present(present(score.books[0], 'score.books[0]').scores[0], "present(score.books[0], 'score.books[0]').scores[0]")
      .music.children[0],
    "present(present(score.books[0], 'score.books[0]').scores[...",
  );
  assert.ok(staff.type === 'staff' && staff.kind === 'ChordNames');
  assert.deepEqual(
    present(staff.voices[0], 'staff.voices[0]').events.map(event => [
      event.value,
      present(event.notes, 'event.notes').map(note => nameOf(note.pitch, 'nederlands')),
    ]),
    [
      ['', ['c']],
      [':7', ['g']],
      [':m7.5-', ['a']],
      ['/', ['e', 'gis']],
      [':sus4/+', ['d', 'a']],
    ],
  );
});

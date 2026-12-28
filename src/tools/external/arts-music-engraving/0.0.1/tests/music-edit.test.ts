/* The edits of a score (etalii.adp spec 120, part G, FR-011, FR-030 to FR-037): each is a splice at the place the music
   is written, in that place's form, and every other note keeps its pitch and its duration: an implied duration is
   written where it would otherwise change, octave marks of relative music are corrected after a note that moved, the
   key spells a note moved by a step, the score's language names the pitches, and music in an included file is changed
   there. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addAfter, addDot, alterBy, beside, typedAfter, makeChord, splitVoices, startOfEmpty } from '../format/edit';
import { addStaff, removeStaff } from '../format/staves';
import {
  addMark,
  addSlur,
  removeMarks,
  setDuration,
  setPitches,
  toRests,
  transpose,
} from '../format/reading/pitches-and-durations';
import {
  setClef,
  setDirection,
  setKey,
  setStaffName,
  setTime,
  setLyrics,
  staffOfEvent,
} from '../format/reading/staves-and-signs';
import { fromKey, scoreOfTexts, type Edited, type Texts } from '../format/reading/settled';
import { eventsOf } from '../format/place-score';
import type { MusicEvent, Staff } from '../format/types';
import { marksOf, nameOf } from '../format/pitch';
import { newExampleFile } from '../disk/starter';
import { entryEdit } from '../client/toolbox';
import { present } from '../../../../../core/platform/present';
import { standIn } from '../../../../../../test/support/stand-in';

const textsOf = (own: string, files: Record<string, string> = {}): Texts =>
  new Map([['', own], ...Object.entries(files)]);
const musicOf = (texts: Texts): MusicEvent[] =>
  eventsOf(
    present(
      present(scoreOfTexts(texts).books[0], 'scoreOfTexts(texts).books[0]').scores[0],
      "present(scoreOfTexts(texts).books[0], 'scoreOfTexts(texts...",
    ).music,
  ).filter(event => ['note', 'chord', 'rest'].includes(event.kind));
/* the pitches as absolute LilyPond names, and the durations, as they are read */
const heard = (texts: Texts): string[] =>
  musicOf(texts).map(
    event =>
      (event.notes?.map(note => nameOf(note.pitch, 'nederlands') + marksOf(note.pitch.octave)).join('+') ?? 'r') +
      `/${2 ** (event.duration?.log ?? 2)}${'.'.repeat(event.duration?.dots ?? 0)}`,
  );
const done = (edited: Edited): Texts => {
  assert.equal(edited.refused, undefined, edited.refused);
  return present(edited.texts, 'edited.texts');
};
const nth = (texts: Texts, index: number): string => fromKey(present(musicOf(texts)[index], 'musicOf(texts)[index]'));

test('a duration is written where the note is, and the next note keeps the duration it had', () => {
  const texts = textsOf("\\relative { c'4 d e f }");
  const edited = done(setDuration(texts, [nth(texts, 1)], 3, 0));
  assert.equal(edited.get(''), "\\relative { c'4 d8 e4 f }");
  assert.deepEqual(heard(edited), ["c'/4", "d'/8", "e'/4", "f'/4"]);
  const dotted = done(setDuration(texts, [nth(texts, 0), nth(texts, 3)], 2, 1));
  assert.equal(dotted.get(''), "\\relative { c'4. d4 e f4. }");
});

test('a note moved in relative music is written relative, and the note after it stays where it was', () => {
  const texts = textsOf("\\relative c' { c d e f }");
  assert.equal(done(transpose(texts, [nth(texts, 1)], 1)).get(''), "\\relative c' { c e e f }");
  const octave = done(transpose(texts, [nth(texts, 1)], 0, 1));
  assert.equal(octave.get(''), "\\relative c' { c d' e, f }");
  assert.deepEqual(heard(octave), ["c'/4", "d''/4", "e'/4", "f'/4"]);
  const down = done(transpose(texts, [nth(texts, 2)], -1));
  assert.equal(down.get(''), "\\relative c' { c d d f }");
});

test('absolute music is written absolute, and a step follows the key', () => {
  const absolute = textsOf("{ c'4 d' e' }");
  assert.equal(done(transpose(absolute, [nth(absolute, 1)], 1)).get(''), "{ c'4 e' e' }");
  const keyed = textsOf("\\relative { \\key d \\major d'4 e }");
  assert.equal(done(transpose(keyed, [nth(keyed, 1)], 1)).get(''), "\\relative { \\key d \\major d'4 fis }");
});

test("pitches are named in the score's language, and a chord is written as one", () => {
  const texts = textsOf('\\language "english"\n\\relative { c\'4 d }');
  assert.equal(done(transpose(texts, [nth(texts, 1)], 1)).get(''), '\\language "english"\n\\relative { c\'4 e }');
  const chord = done(
    setPitches(texts, nth(texts, 1), [
      { step: 3, alter: 0.5, octave: 0 },
      { step: 5, alter: 0, octave: 0 },
    ]),
  );
  assert.equal(chord.get(''), '\\language "english"\n\\relative { c\'4 <fs a> }');
  assert.deepEqual(heard(chord), ["c'/4", "fis'+a'/4"]);
});

test('a note made a rest keeps its duration, and what follows keeps its pitch', () => {
  const texts = textsOf("\\relative { c'4 g'' a }");
  const before = heard(texts);
  const rested = done(toRests(texts, [nth(texts, 1)]));
  assert.match(present(rested.get(''), "rested.get('')"), /c'4 r a/);
  assert.deepEqual(heard(rested), [before[0], 'r/4', before[2]]);
});

test('marks, ties and slurs are written after the note, once, and taken away again', () => {
  const texts = textsOf("{ c'4 d' e' f' }");
  const marked = done(addMark(texts, [nth(texts, 0), nth(texts, 2)], '-.'));
  assert.equal(marked.get(''), "{ c'4-. d' e'-. f' }");
  assert.equal(done(addMark(marked, [nth(marked, 0)], '-.')).get(''), marked.get(''), 'not twice');
  const loud = done(addMark(marked, [nth(marked, 1)], '\\f'));
  assert.equal(loud.get(''), "{ c'4-. d'\\f e'-. f' }");
  const slurred = done(addSlur(texts, [nth(texts, 3), nth(texts, 1)]));
  assert.equal(slurred.get(''), "{ c'4 d'( e' f') }");
  assert.equal(done(removeMarks(loud, [nth(loud, 1)], { kind: 'dynamic' })).get(''), marked.get(''));
  assert.equal(done(removeMarks(marked, [nth(marked, 2)], { written: '-.' })).get(''), "{ c'4-. d' e' f' }");
  assert.equal(addSlur(texts, [nth(texts, 1)]).refused, 'A slur needs two notes or more selected.');
});

test('music written in an included file is changed there, and only there', () => {
  const texts = textsOf('\\include "music.ily"\n\\score { \\melody }', {
    'music.ily': "melody = \\relative { c'4 d e }",
  });
  const edited = setDuration(texts, [nth(texts, 2)], 1, 0);
  assert.deepEqual(edited.changed, ['music.ily']);
  assert.equal(present(edited.texts, 'edited.texts').get('music.ily'), "melody = \\relative { c'4 d e2 }");
});

test('a note added after another goes in the same voice, and what follows keeps its pitch', () => {
  const texts = textsOf("\\relative { c'4 d e }");
  const added = done(addAfter(texts, nth(texts, 0), { step: 4, alter: 0, octave: 1 }, 3, 0));
  assert.deepEqual(heard(added), ["c'/4", "g''/8", "d'/4", "e'/4"]);
  const rest = done(addAfter(texts, nth(texts, 2), null, 2, 0));
  assert.equal(rest.get(''), "\\relative { c'4 d e r4 }");
});

test('typing a note name adds the nearest note after the selection with its duration, and r, ., + and - do what they say', () => {
  const texts = textsOf("\\relative c'' { c4 e8 g }");
  const [, e] = musicOf(texts);
  const typed = done(typedAfter(texts, fromKey(present(e, 'e')), 1));
  assert.deepEqual(heard(typed), ["c''/4", "e''/8", "d''/8", "g''/8"], 'd is nearest e, an eighth as e is');
  const [low] = musicOf(texts);
  assert.deepEqual(
    heard(done(typedAfter(texts, fromKey(present(low, 'low')), 6))).slice(0, 2),
    ["c''/4", "b'/4"],
    'b is below c',
  );
  assert.deepEqual(heard(done(typedAfter(texts, fromKey(present(low, 'low')), null))).slice(0, 2), ["c''/4", 'r/4']);
  assert.deepEqual(heard(done(addDot(texts, [fromKey(present(low, 'low'))]))).slice(0, 1), ["c''/4."]);
  assert.deepEqual(heard(done(alterBy(texts, [fromKey(present(e, 'e'))], 1)))[1], "eis''/8");
  assert.deepEqual(heard(done(alterBy(texts, [fromKey(present(e, 'e'))], -1)))[1], "es''/8");
  assert.equal(beside(texts, fromKey(present(e, 'e')), 1), fromKey(present(musicOf(texts)[2], 'musicOf(texts)[2]')));
  assert.equal(beside(texts, fromKey(present(low, 'low')), -1), undefined);
});

test('lyrics typed for a staff are sung one syllable to a note, a verse is written anew where it is, and another is added', () => {
  const staffOf = (texts: Texts): Staff =>
    present(staffOfEvent(scoreOfTexts(texts), nth(texts, 0)), 'staffOfEvent(scoreOfTexts(texts), nth(texts, 0))');
  const words = (texts: Texts, verse: number) =>
    present(staffOf(texts).lyrics[verse], 'staffOf(texts).lyrics[verse]').syllables.map(one => one.text);
  let texts = textsOf("\\score { \\new Staff \\relative c' { c4 d e f | g1 } }");
  texts = done(setLyrics(texts, nth(texts, 0), 0, 'Twin -- kle twin -- kle star'));
  assert.equal(
    texts.get(''),
    "\\score { \\new Staff \\relative c' { c4 d e f | g1 } \\addlyrics { Twin -- kle twin -- kle star } }",
  );
  assert.deepEqual(words(texts, 0), ['Twin', 'kle', 'twin', 'kle', 'star']);
  texts = done(setLyrics(texts, nth(texts, 2), 0, 'Up a -- bove the world'));
  assert.deepEqual(words(texts, 0), ['Up', 'a', 'bove', 'the', 'world']);
  texts = done(setLyrics(texts, nth(texts, 0), 1, 'How I won -- der what'));
  assert.deepEqual(words(texts, 1), ['How', 'I', 'won', 'der', 'what']);
  assert.deepEqual(heard(texts), ["c'/4", "d'/4", "e'/4", "f'/4", "g'/1"], 'the notes are as they were');
  assert.match(
    present(setLyrics(texts, nth(texts, 0), 3, 'la').refused, "setLyrics(texts, nth(texts, 0), 3, 'la').refused"),
    /the next is 3/,
  );
  assert.match(
    present(
      setLyrics(texts, nth(texts, 0), 0, 'la { la').refused,
      "setLyrics(texts, nth(texts, 0), 0, 'la { la').refused",
    ),
    /no \{ \}/,
  );
  const held = textsOf("tune = { c'4 d' }\n\\score { \\new Staff \\tune }");
  assert.match(
    present(setLyrics(held, nth(held, 0), 0, 'la la').refused, "setLyrics(held, nth(held, 0), 0, 'la la').refused"),
    /not written right after/,
  );
});

test("notes written one after another become one chord, and a chord's notes become two voices", () => {
  const texts = textsOf("\\relative { c'4 e g-. c f,2 }");
  const chord = done(makeChord(texts, [nth(texts, 2), nth(texts, 1), nth(texts, 0)]));
  assert.equal(chord.get(''), "\\relative { <c' e g>4 c' f,2 }");
  assert.deepEqual(heard(chord), ["c'+e'+g'/4", "c''/4", "f'/2"]);
  const voices = done(splitVoices(chord, [nth(chord, 0)]));
  assert.deepEqual(heard(voices), ["g'/4", "c'+e'/4", "c''/4", "f'/2"]);
  assert.match(present(voices.get(''), "voices.get('')"), /<< \{ g'?4 \} \\\\ \{ <c,? e>4 \} >>/);
  assert.equal(
    makeChord(texts, [nth(texts, 0), nth(texts, 2)]).refused,
    'The notes selected are not written one right after another in one voice.',
  );
  assert.equal(makeChord(texts, [nth(texts, 0)]).refused, 'Make Chord needs two notes or more selected.');
  assert.equal(splitVoices(texts, [nth(texts, 0)]).refused, 'Split into Voices takes chords of two notes or more.');
});

test("a staff's names and clef, a bar's key and time and a slur's place are written where they are, or where they start", () => {
  const texts = textsOf(String.raw`\new Staff \relative { \time 3/4 c'4 d( e) | f2.\< | g4\! a b | }`);
  const at = (index: number) => nth(texts, index);
  const named = done(setStaffName(texts, at(0), 'instrument', 'Flute'));
  assert.equal(
    named.get(''),
    String.raw`\new Staff \with { instrumentName = "Flute" } \relative { \time 3/4 c'4 d( e) | f2.\< | g4\! a b | }`,
  );
  assert.match(
    present(
      done(setStaffName(named, nth(named, 1), 'instrument', 'Alto "flute"')).get(''),
      "done(setStaffName(named, nth(named, 1), 'instrument', 'Al...",
    ),
    /= "Alto \\"flute\\"" }/,
  );
  assert.match(
    present(
      done(setStaffName(named, nth(named, 1), 'short', 'Fl.')).get(''),
      "done(setStaffName(named, nth(named, 1), 'short', 'Fl.'))....",
    ),
    /\\with { shortInstrumentName = "Fl." instrumentName/,
  );
  /* the clef where the voice starts, the key and the time where the bar starts, the time already there replaced */
  assert.equal(
    done(setClef(texts, at(3), 'bass')).get(''),
    String.raw`\new Staff \relative { \time 3/4 \clef bass c'4 d( e) | f2.\< | g4\! a b | }`,
  );
  assert.equal(
    done(setKey(texts, at(4), { step: 4, alter: 0, octave: 0 }, 'minor')).get(''),
    String.raw`\new Staff \relative { \time 3/4 c'4 d( e) | f2.\< | \key g \minor g4\! a b | }`,
  );
  assert.equal(
    done(setTime(texts, at(3), 6, 8)).get(''),
    String.raw`\new Staff \relative { \time 3/4 c'4 d( e) | \time 6/8 f2.\< | g4\! a b | }`,
  );
  assert.equal(
    done(setTime(texts, at(1), 4, 4)).get(''),
    String.raw`\new Staff \relative { \time 4/4 c'4 d( e) | f2.\< | g4\! a b | }`,
  );
  assert.deepEqual(heard(done(setClef(texts, at(3), 'bass'))), heard(texts), 'the notes are where they were');
  /* a slur above, read as one; a hairpin below, and back where LilyPond puts it */
  const slur = present(
    present(musicOf(texts)[1], 'musicOf(texts)[1]').marks.find(mark => mark.kind === 'slur'),
    "present(musicOf(texts)[1], 'musicOf(texts)[1]').marks.fin...",
  );
  const above = done(setDirection(texts, at(1), fromKey(slur), 'up'));
  assert.match(present(above.get(''), "above.get('')"), /d\^\( e\)/);
  assert.equal(
    present(musicOf(above)[1], 'musicOf(above)[1]').marks.find(mark => mark.kind === 'slur')?.direction,
    'up',
  );
  const hairpin = present(
    present(musicOf(texts)[3], 'musicOf(texts)[3]').marks.find(mark => mark.kind === 'hairpin'),
    "present(musicOf(texts)[3], 'musicOf(texts)[3]').marks.fin...",
  );
  const below = done(setDirection(texts, at(3), fromKey(hairpin), 'down'));
  assert.match(present(below.get(''), "below.get('')"), /f2\._\\</);
  const back = present(
    present(musicOf(below)[3], 'musicOf(below)[3]').marks.find(mark => mark.kind === 'hairpin'),
    "present(musicOf(below)[3], 'musicOf(below)[3]').marks.fin...",
  );
  assert.equal(done(setDirection(below, nth(below, 3), fromKey(back), 'default')).get(''), texts.get(''));
  assert.equal(setTime(texts, at(0), 3, 5).refused, '3/5 is no time LilyPond writes.');
  assert.equal(
    setStaffName(textsOf("{ c'4 }"), nth(textsOf("{ c'4 }"), 0), 'instrument', 'X').refused,
    'This staff is made without \\new Staff, so it has no place to be named.',
  );
});

test('a new score is filled from its empty bar: a note takes the place of empty time, and what is left of it stays', () => {
  const texts = textsOf(newExampleFile());
  const empty = present(startOfEmpty(texts), 'startOfEmpty(texts)');
  assert.ok(empty, 'a new score has a place to add to with nothing selected');
  const one = done(addAfter(texts, empty, { step: 0, alter: 0, octave: 0 }, 2, 0));
  assert.match(present(one.get(''), "one.get('')"), /\\time 4\/4\n {4}c'4 s2\.\n/);
  assert.equal(startOfEmpty(one), undefined, 'a score with music adds after what is selected');
  const two = done(addAfter(one, nth(one, 0), { step: 1, alter: 0, octave: 0 }, 1, 0));
  assert.match(present(two.get(''), "two.get('')"), /c'4 d'2 s4\n/);
  const full = done(addAfter(two, nth(two, 1), null, 2, 0));
  assert.match(present(full.get(''), "full.get('')"), /c'4 d'2 r4\n/);
  assert.deepEqual(heard(full), ["c'/4", "d'/2", 'r/4']);
  /* a spacer whose time no one value is, and a note longer than the spacer */
  const odd = done(
    addAfter(
      textsOf('{ s2 }'),
      fromKey(
        present(
          eventsOf(
            present(
              present(scoreOfTexts(textsOf('{ s2 }')).books[0], "scoreOfTexts(textsOf('{ s2 }')).books[0]").scores[0],
              "present(scoreOfTexts(textsOf('{ s2 }')).books[0], 'scoreO...",
            ).music,
          ).find(event => event.kind === 'spacer'),
          "eventsOf(present(present(scoreOfTexts(textsOf('{ s2 }'))....",
        ),
      ),
      null,
      4,
      1,
    ),
  );
  assert.equal(odd.get(''), '{ r16. s1*13/32 }');
  /* typed, a note after empty time is a quarter */
  assert.match(
    present(done(typedAfter(texts, empty, 4)).get(''), "done(typedAfter(texts, empty, 4)).get('')"),
    /g4? s2\./,
  );
});

test('the Toolbox fills an empty score with nothing selected, and still asks for a note to add after in one with music', () => {
  const adding = (entry: string) => standIn<Parameters<typeof entryEdit>[1]>({ entry, picked: '' });
  const texts = textsOf(newExampleFile());
  const added = done(entryEdit(texts, adding('note:2'), undefined));
  assert.match(present(added.get(''), "added.get('')"), /c''4 s2\./);
  assert.match(entryEdit(added, adding('note:2'), undefined).refused ?? '', /Select a note first/);
  assert.match(entryEdit(texts, adding('mark:->'), undefined).refused ?? '', /Select a note first/);
});

test('an instrument is a staff of its own after the one selected, with empty bars as the score has, which notes fill; and it is taken out again', () => {
  const lone = textsOf(String.raw`\score {
  \new Staff \with { instrumentName = "Flute" } \relative c'' { \key g \major \time 3/4 g4 a b | c2. | }
}`);
  const viola = done(addStaff(lone, nth(lone, 1), 'Viola', 'alto'));
  assert.equal(
    viola.get(''),
    String.raw`\score {
  <<
    \new Staff \with { instrumentName = "Flute" } \relative c'' { \key g \major \time 3/4 g4 a b | c2. | }
    \new Staff \with { instrumentName = "Viola" } {
      \clef alto \key g \major
      s2. | s2. |
    }
  >>
}`,
  );
  assert.deepEqual(heard(viola), heard(lone), 'the music that was there stays as it was');
  const staves = present(
    present(scoreOfTexts(viola).books[0], 'scoreOfTexts(viola).books[0]').scores[0],
    "present(scoreOfTexts(viola).books[0], 'scoreOfTexts(viola...",
  ).music.children;
  assert.deepEqual(
    staves.map(staff => staff.type === 'staff' && staff.instrument),
    ['Flute', 'Viola'],
  );
  /* its first empty bar is selected, and a note added there takes its place */
  const added = done(addStaff(lone, undefined, 'Viola', 'alto'));
  const picked = present(
    present(addStaff(lone, undefined, 'Viola', 'alto').picked, "addStaff(lone, undefined, 'Viola', 'alto').picked")[0],
    "present(addStaff(lone, undefined, 'Viola', 'alto').picked...",
  );
  const played = done(addAfter(added, picked, { step: 4, alter: 0, octave: 0 }, 1, 1));
  assert.match(present(played.get(''), "played.get('')"), /\n {6}g'2\. \| s2\. \|\n/);
  /* a third goes after the last staff, inside the << >> that is there now */
  const cello = done(addStaff(viola, undefined, 'Cello', 'bass'));
  assert.match(
    present(cello.get(''), "cello.get('')"),
    /"Viola"[^]*\n {4}\\new Staff \\with \{ instrumentName = "Cello" \} \{\n {6}\\clef bass \\key g \\major\n {6}s2\. \| s2\. \|\n {4}\}\n {2}>>/,
  );
  /* an upbeat's bar is as short in the new staff, which goes after the group the staff selected is in */
  const upbeat = textsOf(
    String.raw`\score { << \new Staff { \time 3/4 \partial 4 c'4 | d'2. } \new PianoStaff << \new Staff { c'4 | c'2. } \new Staff { \clef bass c4 | c2. } >> >> }`,
  );
  assert.match(
    present(
      done(addStaff(upbeat, nth(upbeat, 2), 'Horn', 'treble')).get(''),
      "done(addStaff(upbeat, nth(upbeat, 2), 'Horn', 'treble'))....",
    ),
    /c2\. \} >>\n\\new Staff \\with \{ instrumentName = "Horn" \} \{\n {2}\\clef treble\n {2}s4 \| s2\. \|\n\} >> \}$/,
  );
  /* taken out again, the score is as it was before it was added, but for the << >>; its last staff stays */
  const cellos = present(
    present(scoreOfTexts(cello).books[0], 'scoreOfTexts(cello).books[0]').scores[0],
    "present(scoreOfTexts(cello).books[0], 'scoreOfTexts(cello...",
  ).music.children;
  const last = present(cellos.at(-1), 'cellos.at(-1)');
  assert.ok(last.type === 'staff');
  const removed = done(
    removeStaff(
      cello,
      fromKey(
        present(
          present(last.voices[0], 'last.voices[0]').events.find(event => event.kind === 'spacer'),
          "present(last.voices[0], 'last.voices[0]').events.find(eve...",
        ),
      ),
    ),
  );
  assert.equal(removed.get(''), viola.get(''));
  assert.match(removeStaff(lone, nth(lone, 0)).refused ?? '', /keeps its last staff/);
});

test('drums are a staff of their own in \\drummode, filled with drums by name, the nearest drum where a pitch is given (Peter, 2026-12-18)', () => {
  const lone = textsOf(String.raw`\score {
  \new Staff \with { instrumentName = "Guitar" } { \clef "treble_8" \time 2/4 e4 g | a2 | }
}`);
  /* a clef with an octave mark is written in quotes, as LilyPond would read _8 as a fingering */
  const guitar = done(addStaff(lone, undefined, 'Electric Guitar', 'treble_8'));
  assert.match(present(guitar.get(''), "guitar.get('')"), /\\clef "treble_8"\n/);
  assert.deepEqual(scoreOfTexts(guitar).problems, []);
  const drums = addStaff(lone, undefined, 'Drums', 'percussion');
  const added = done(drums);
  assert.match(
    present(added.get(''), "added.get('')"),
    /\n {4}\\new DrumStaff \\with \{ instrumentName = "Drums" \} \\drummode \{\n {6}s2 \| s2 \|\n {4}\}\n {2}>>/,
  );
  /* a note added on its first empty bar is the drum drawn nearest the pitch: the place of the snare */
  const snare = done(
    addAfter(
      added,
      present(present(drums.picked, 'drums.picked')[0], "present(drums.picked, 'drums.picked')[0]"),
      { step: 0, alter: 0, octave: 1 },
      2,
      0,
    ),
  );
  assert.match(present(snare.get(''), "snare.get('')"), /\\drummode \{\n {6}sn4 s4 \| s2 \|/);
  const staff = present(
    present(
      present(scoreOfTexts(snare).books[0], 'scoreOfTexts(snare).books[0]').scores[0],
      "present(scoreOfTexts(snare).books[0], 'scoreOfTexts(snare...",
    ).music.children.at(-1),
    "present(present(scoreOfTexts(snare).books[0], 'scoreOfTex...",
  );
  assert.ok(staff.type === 'staff' && staff.kind === 'DrumStaff');
  const note = present(
    present(staff.voices[0], 'staff.voices[0]').events.find(event => event.kind === 'note'),
    "present(staff.voices[0], 'staff.voices[0]').events.find(e...",
  );
  assert.equal(note.drums, true);
  assert.equal(present(present(note.notes, 'note.notes')[0], "present(note.notes, 'note.notes')[0]").drum, 'sn');
  /* a chord of drums is written by their names, and a drum has no sharps or flats */
  const both = done(
    setPitches(snare, fromKey(note), [
      { step: 3, alter: 0, octave: 0 },
      { step: 4, alter: 0, octave: 1 },
    ]),
  );
  assert.match(present(both.get(''), "both.get('')"), /<bd hh>4 s4/);
  const chord = present(
    present(
      present(scoreOfTexts(both).books[0], 'scoreOfTexts(both).books[0]').scores[0],
      "present(scoreOfTexts(both).books[0], 'scoreOfTexts(both)....",
    ).music.children.at(-1),
    "present(present(scoreOfTexts(both).books[0], 'scoreOfText...",
  );
  assert.ok(chord.type === 'staff');
  assert.match(
    alterBy(
      both,
      [
        fromKey(
          present(
            present(chord.voices[0], 'chord.voices[0]').events.find(event => event.kind === 'chord'),
            "present(chord.voices[0], 'chord.voices[0]').events.find(e...",
          ),
        ),
      ],
      1,
    ).refused ?? '',
    /no sharps or flats/,
  );
});

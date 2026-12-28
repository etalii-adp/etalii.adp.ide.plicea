/* The edits of a score as splices of its texts (etalii.adp spec 120, FR-011, FR-030 to FR-037): a duration, a pitch, a
   mark, a tie or a slur, a note made a rest, a note added. Each is written in the file and at the place the music is
   written in, in the form the place uses: the language of its pitch names, and its octaves as that place reads them,
   relative to the note before, fixed or absolute. Rather than know each of LilyPond's ways of reading an octave, an
   edit writes what it means, reads the score again, and corrects the octave marks of the first note that is not where
   it should be, the one edited or the one after it, until every note is where it was or is meant to be. So also
   whatever follows a note whose duration was implied keeps its duration, as the duration it took is written to it.
   A text that changes nothing else is what an edit leaves; what it cannot write so is refused, with why. */
import {
  type Edited,
  MUSIC,
  type Meant,
  PITCHED,
  type Texts,
  durationAt,
  durationText,
  fromKey,
  onDrum,
  samePitch,
  scoreOfTexts,
  settled,
  spelled,
  written,
} from './reading/settled';
import type { MusicEvent, Pitch, Score, Staff, StaffGroup } from './types';
import { named, nothing, setDuration, setPitches, voicesOfGroup } from './reading/pitches-and-durations';
import { type Rational, mul, rational, same, sub } from './rational';
import { present } from '../../../../../core/platform/present';
import { drumAt } from './drums';
import { marksOf, nameOf } from './pitch';

/* adds a note (or a rest, with no pitch) of a duration after an event, in the same voice */
export function addAfter(texts: Texts, from: string, pitch: Pitch | null, log: number, dots: number): Edited {
  const score = scoreOfTexts(texts);
  const [one] = named(score, [from]);
  if (!one || !MUSIC.has(one.event.kind)) {
    return nothing('to add after');
  }
  const { event, index } = one;
  /* in a voice of drums the note is the drum drawn nearest the pitch */
  const sounding = pitch && event.drums ? onDrum(pitch) : pitch;
  const text = (sounding ? spelled(sounding, score.language, event.drums) : 'r') + durationText(log, dots);
  const added: Meant = { pitches: sounding ? [sounding] : [], log, dots };
  /* empty time, as the bar of a new score, is filled: the note takes the place of the spacer it is added on or before,
     and what is left of the spacer's time stays a spacer after it */
  const all = written(score);
  const next = all[index + 1];
  const file = texts.get(event.from.file) ?? '';
  const spacer =
    event.kind === 'spacer'
      ? { event, index, start: event.from.start }
      : next?.kind === 'spacer' &&
          next.from.file === event.from.file &&
          /^\s*$/.test(file.slice(event.from.end, next.from.start))
        ? { event: next, index: index + 1, start: event.from.end }
        : undefined;
  if (!spacer) {
    return settled(
      texts,
      [{ file: event.from.file, start: event.from.end, end: event.from.end, text: ' ' + text }],
      new Map(),
      [],
      { inserted: new Map([[index + 1, added]]) },
    );
  }
  const left = sub(lengthOfDuration(spacer.event.duration), lengthOfDuration({ log, dots, factor: rational(1) }));
  const rest = left.n > 0 ? spacerOf(left) : undefined;
  const inserted = new Map<number, Meant>([[spacer.index, added]]);
  if (rest) {
    inserted.set(spacer.index + 1, rest.meant);
  }
  const lead = spacer.event === event ? '' : ' ';
  return settled(
    texts,
    [
      {
        file: event.from.file,
        start: spacer.start,
        end: spacer.event.from.end,
        text: lead + text + (rest ? ' ' + rest.text : ''),
      },
    ],
    new Map(),
    [],
    { removed: new Set([spacer.index]), inserted, picks: [spacer.index] },
  );
}
/* where music is added when nothing is selected: the end of the first staff's music, while the score has no note,
   chord or rest at all, as a new score has only empty time (a spacer) */
export function startOfEmpty(texts: Texts): string | undefined {
  const score = scoreOfTexts(texts);
  if (written(score).some(event => MUSIC.has(event.kind) && event.kind !== 'spacer')) {
    return undefined;
  }
  const first = score.books[0]?.scores[0];
  if (!first) {
    return undefined;
  }
  const staves = (group: StaffGroup): Staff[] =>
    group.children.flatMap(child => (child.type === 'group' ? staves(child) : [child]));
  const events = staves(first.music)[0]?.voices[0]?.events ?? [];
  const last = events.filter(event => event.kind === 'spacer').at(-1);
  return last && fromKey(last);
}
/* the length of a duration in whole notes; an implied one is a quarter */
function lengthOfDuration(duration: MusicEvent['duration']): Rational {
  if (!duration) {
    return rational(1, 4);
  }
  const base = rational(2 ** duration.dots * 2 - 1, 2 ** (duration.log + duration.dots));
  return mul(base, duration.factor);
}
/* a spacer of a length, as one value with dots where there is one, else as whole notes times a fraction */
export function spacerOf(length: Rational): { text: string; meant: Meant } {
  for (let log = 0; log <= 7; log++) {
    for (let dots = 0; dots <= 3; dots++) {
      if (same(lengthOfDuration({ log, dots, factor: rational(1) }), length)) {
        return { text: 's' + durationText(log, dots), meant: { log, dots } };
      }
    }
  }
  return { text: `s1*${length.n}/${length.d}`, meant: { log: 0, dots: 0 } };
}

/* the notes and chords named, in the order they are written, where they follow one another in one file with nothing
   but spaces between them: what Make Chord joins and Split into Voices parts; or why they do not */
function inARow(
  texts: Texts,
  score: Score,
  froms: readonly string[],
): Array<{ event: MusicEvent; index: number }> | string {
  const events = named(score, froms)
    .filter(one => PITCHED.has(one.event.kind))
    .sort((a, b) => a.index - b.index);
  if (!events.length) {
    return 'Nothing with a pitch is selected.';
  }
  for (let at = 1; at < events.length; at++) {
    const one = present(events[at - 1], 'events[at - 1]');
    const next = present(events[at], 'events[at]');
    const text = texts.get(one.event.from.file) ?? '';
    if (
      next.index !== one.index + 1 ||
      next.event.from.file !== one.event.from.file ||
      !/^\s*$/.test(text.slice(one.event.from.end, next.event.from.start))
    ) {
      return 'The notes selected are not written one right after another in one voice.';
    }
  }
  return events;
}
const height = (pitch: Pitch): number => pitch.octave * 7 + pitch.step;
/* a pitch as the language names it, with its octave written as an absolute one; reading the score again corrects the
   marks where the place reads octaves another way */
const pitchText = (pitch: Pitch, language: string, drums?: boolean): string =>
  drums ? drumAt(pitch) : nameOf(pitch, language) + marksOf(pitch.octave);
/* what follows the pitch of an event as it is written: its duration, written as it was or as it was implied, and its
   marks */
function tailOf(text: string, event: MusicEvent): string {
  const at = durationAt(text, event);
  const duration = at.written ? '' : durationText(event.duration?.log ?? 2, event.duration?.dots ?? 0);
  return duration + text.slice(at.start, event.from.end);
}

/* Make Chord (FR-034): the notes and chords named, written one after another, become one chord in the place of the
   first, of every pitch among them, lowest first, with the first one's duration and marks */
export function makeChord(texts: Texts, froms: readonly string[]): Edited {
  const score = scoreOfTexts(texts);
  const events = inARow(texts, score, froms);
  if (typeof events === 'string') {
    return { refused: events };
  }
  if (events.length < 2) {
    return { refused: 'Make Chord needs two notes or more selected.' };
  }
  const pitches = events
    .flatMap(one => present(one.event.notes, 'one.event.notes').map(note => note.pitch))
    .filter((pitch, at, all) => all.findIndex(other => samePitch(other, pitch)) === at)
    .sort((a, b) => height(a) - height(b) || a.alter - b.alter);
  const first = present(events[0], 'events[0]').event;
  const last = present(events.at(-1), 'events.at(-1)').event;
  const text = texts.get(first.from.file) ?? '';
  const chord = `<${pitches.map(pitch => pitchText(pitch, score.language, first.drums)).join(' ')}>`;
  return settled(
    texts,
    [{ file: first.from.file, start: first.from.start, end: last.from.end, text: chord + tailOf(text, first) }],
    new Map([
      [present(events[0], 'events[0]').index, { pitches, log: first.duration?.log, dots: first.duration?.dots }],
    ]),
    [present(events[0], 'events[0]').index],
    { removed: new Set(events.slice(1).map(one => one.index)) },
  );
}

/* Split into Voices (FR-034): the chords named, written one after another, become two voices at once, the highest note
   of each in the upper one with its marks, the others in the lower one, each with the chord's duration */
export function splitVoices(texts: Texts, froms: readonly string[]): Edited {
  const score = scoreOfTexts(texts);
  const events = inARow(texts, score, froms);
  if (typeof events === 'string') {
    return { refused: events };
  }
  if (events.some(one => (one.event.notes?.length ?? 0) < 2)) {
    return { refused: 'Split into Voices takes chords of two notes or more.' };
  }
  const first = present(events[0], 'events[0]').event;
  const last = present(events.at(-1), 'events.at(-1)').event;
  const text = texts.get(first.from.file) ?? '';
  const parts = events.map(({ event }) => {
    const sorted = [...present(event.notes, 'event.notes').map(note => note.pitch)].sort(
      (a, b) => height(a) - height(b),
    );
    const top = present(sorted.at(-1), 'sorted.at(-1)');
    const rest = sorted.slice(0, -1);
    const tail = tailOf(text, event);
    const duration = durationText(event.duration?.log ?? 2, event.duration?.dots ?? 0);
    const tie = text.slice(durationAt(text, event).end, event.from.end).includes('~') ? '~' : '';
    const lower = rest.map(pitch => pitchText(pitch, score.language, event.drums));
    return {
      upper: pitchText(top, score.language, event.drums) + tail,
      lower: (lower.length > 1 ? `<${lower.join(' ')}>` : present(lower[0], 'lower[0]')) + duration + tie,
      meantUpper: { pitches: [top], log: event.duration?.log, dots: event.duration?.dots },
      meantLower: { pitches: rest, log: event.duration?.log, dots: event.duration?.dots },
    };
  });
  const written = `<< { ${parts.map(one => one.upper).join(' ')} } \\\\ { ${parts.map(one => one.lower).join(' ')} } >>`;
  const at = present(events[0], 'events[0]').index;
  const inserted = new Map<number, Meant>();
  parts.forEach((one, index) => {
    inserted.set(at + index, one.meantUpper);
    inserted.set(at + parts.length + index, one.meantLower);
  });
  return settled(
    texts,
    [{ file: first.from.file, start: first.from.start, end: last.from.end, text: written }],
    new Map(),
    [],
    { removed: new Set(events.map(one => one.index)), inserted },
  );
}

/* ---- keyboard entry (etalii.adp spec 120, FR-033, research R7) ---- */

/* the pitch of a step nearest to another, as LilyPond's relative mode reads a note name: within a fourth */
export function nearest(step: number, to: Pitch): Pitch {
  const from = to.octave * 7 + to.step;
  let octave = to.octave;
  let at = octave * 7 + step;
  if (at - from > 3) {
    octave--;
  } else if (from - at > 3) {
    octave++;
  }
  at = octave * 7 + step;
  return { step, alter: 0, octave: Math.floor(at / 7) };
}

/* Adds a note of a step (or a rest, where none) after an event, as typing its name does: the nearest pitch to the last
   note at or before it, and the duration of that event where none is given. */
export function typedAfter(texts: Texts, from: string, step: number | null, log?: number, dots?: number): Edited {
  const score = scoreOfTexts(texts);
  const all = written(score);
  const index = all.findIndex(event => fromKey(event) === from);
  const event = all[index];
  if (!event || !MUSIC.has(event.kind)) {
    return nothing('to type after');
  }
  const before = all
    .slice(0, index + 1)
    .reverse()
    .find(one => one.from.file === event.from.file && PITCHED.has(one.kind));
  const last = before?.notes?.at(0)?.pitch ?? { step: 0, alter: 0, octave: 0 };
  return addAfter(
    texts,
    from,
    step === null ? null : nearest(step, last),
    /* after empty time a typed note is a quarter, as it is where nothing was typed yet */
    log ?? (event.kind === 'spacer' ? 2 : Math.max(0, event.duration?.log ?? 2)),
    dots ?? (log === undefined && event.kind !== 'spacer' ? (event.duration?.dots ?? 0) : 0),
  );
}

/* raises or lowers the notes and chords named by a semitone, as + and - do: a sharp more, or a flat more */
export function alterBy(texts: Texts, froms: readonly string[], by: 1 | -1): Edited {
  const score = scoreOfTexts(texts);
  const [one, ...more] = named(score, froms).filter(found => PITCHED.has(found.event.kind));
  if (!one) {
    return nothing('with a pitch');
  }
  if (more.length) {
    return { refused: 'An accidental is typed on one note or chord at a time.' };
  }
  if (one.event.drums) {
    return { refused: 'A drum has no sharps or flats.' };
  }
  const pitches = present(one.event.notes, 'one.event.notes').map(note => ({
    ...note.pitch,
    alter: note.pitch.alter + by / 2,
  }));
  if (pitches.some(pitch => Math.abs(pitch.alter) > 1)) {
    return { refused: 'LilyPond writes no more than a double sharp or flat.' };
  }
  return setPitches(texts, fromKey(one.event), pitches);
}

/* adds a dot to the duration of the notes, chords and rests named, as . does; up to two */
export function addDot(texts: Texts, froms: readonly string[]): Edited {
  const events = named(scoreOfTexts(texts), froms).filter(one => one.event.duration);
  if (!events.length) {
    return nothing('that has a duration');
  }
  const [first, ...more] = events;
  if (more.length) {
    return { refused: 'A dot is typed on one note, chord or rest at a time.' };
  }
  const duration = present(present(first, 'first').event.duration, "present(first, 'first').event.duration");
  if (duration.dots >= 2) {
    return { refused: 'A note has two dots at most here.' };
  }
  return setDuration(texts, froms, duration.log, duration.dots + 1);
}

/* the note, chord or rest before or after one in its voice, as Left and Right move to; undefined at either end */
export function beside(texts: Texts, from: string, by: 1 | -1): string | undefined {
  const score = scoreOfTexts(texts);
  for (const book of score.books) {
    for (const one of book.scores) {
      for (const voice of voicesOfGroup(one.music)) {
        const music = voice.events.filter(event => MUSIC.has(event.kind));
        const at = music.findIndex(event => fromKey(event) === from);
        if (at >= 0) {
          const next = music[at + by];
          return next ? fromKey(next) : undefined;
        }
      }
    }
  }
  return undefined;
}

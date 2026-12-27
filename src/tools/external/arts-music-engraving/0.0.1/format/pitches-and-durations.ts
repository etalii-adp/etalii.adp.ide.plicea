/* Edits of the notes that are chosen: how long they last, which pitches they have, and their marks and slurs. */
import type { MusicEvent, Pitch, Score } from '../model/types';
import {
  type Edited,
  MUSIC,
  type Meant,
  PITCHED,
  type Splice,
  type Texts,
  durationAt,
  durationText,
  fromKey,
  marksText,
  onDrum,
  partsOf,
  scoreOfTexts,
  settled,
  spelled,
  written,
} from './settled';
import { present } from '../../../../../core/platform/present';
import { fifthsOf, keyAlterations } from '../model/keys';
import { drumAt } from './drums';
import { nameOf } from './pitch';

/* the events a list of signs names, as the score has them now, with their place in the order they are written */
export function named(score: Score, froms: readonly string[]): Array<{ event: MusicEvent; index: number }> {
  const all = written(score);
  return froms
    .map(from => all.findIndex(event => fromKey(event) === from))
    .filter(index => index >= 0)
    .map(index => ({ event: present(all[index], 'all[index]'), index }));
}
export const nothing = (what: string): Edited => ({ refused: `Nothing ${what} is selected.` });

/* sets the duration of the notes, chords and rests named */
export function setDuration(texts: Texts, froms: readonly string[], log: number, dots: number): Edited {
  const events = named(scoreOfTexts(texts), froms).filter(
    one => MUSIC.has(one.event.kind) && one.event.kind !== 'spacer',
  );
  if (!events.length) {
    return nothing('that has a duration');
  }
  const splices: Splice[] = events.map(({ event }) => {
    const at = durationAt(texts.get(event.from.file) ?? '', event);
    return { file: event.from.file, start: at.start, end: at.end, text: durationText(log, dots) };
  });
  /* the music after each that takes its duration from it keeps the one it has, written, which reading the score
     again would otherwise find and write */
  const all = written(scoreOfTexts(texts));
  const edited = new Set(events.map(one => one.index));
  for (const { event, index } of events) {
    const next = all[index + 1];
    if (
      !next ||
      edited.has(index + 1) ||
      next.from.file !== event.from.file ||
      next.kind === 'chord' ||
      !MUSIC.has(next.kind)
    ) {
      continue;
    }
    if (!next.duration || next.duration.factor.n !== next.duration.factor.d) {
      continue;
    }
    const at = durationAt(texts.get(next.from.file) ?? '', next);
    if (!at.written) {
      splices.push({
        file: next.from.file,
        start: at.start,
        end: at.end,
        text: durationText(next.duration.log, next.duration.dots),
      });
    }
  }
  return settled(
    texts,
    splices,
    new Map(events.map(({ index }) => [index, { log, dots }])),
    events.map(one => one.index),
  );
}

/* moves the notes and chords named by steps of their key (up where steps is more than 0), or by whole octaves */
export function transpose(texts: Texts, froms: readonly string[], steps: number, octaves = 0): Edited {
  const score = scoreOfTexts(texts);
  const events = named(score, froms).filter(one => PITCHED.has(one.event.kind));
  if (!events.length) {
    return nothing('with a pitch');
  }
  const language = score.language;
  const splices: Splice[] = [];
  const meant = new Map<number, Meant>();
  for (const { event, index } of events) {
    const alterations = keyAlterations(keyBefore(score, event));
    const pitches = present(event.notes, 'event.notes').map(note => {
      const at = note.pitch.octave * 7 + note.pitch.step + steps;
      const octave = Math.floor(at / 7) + octaves;
      const step = at - Math.floor(at / 7) * 7;
      const pitch = { step, octave, alter: steps ? present(alterations[step], 'alterations[step]') : note.pitch.alter };
      return event.drums ? onDrum(pitch) : pitch;
    });
    meant.set(index, { pitches });
    present(event.notes, 'event.notes').forEach((note, at) => {
      const text = texts.get(event.from.file) ?? '';
      const parts = partsOf(text.slice(note.from.start, note.from.end));
      splices.push({
        file: event.from.file,
        start: note.from.start,
        end: note.from.end,
        text: event.drums
          ? drumAt(present(pitches[at], 'pitches[at]')) + (parts?.tail ?? '')
          : nameOf(present(pitches[at], 'pitches[at]'), language) + marksText(parts?.marks ?? 0) + (parts?.tail ?? ''),
      });
    });
  }
  return settled(
    texts,
    splices,
    meant,
    events.map(one => one.index),
  );
}

/* sets the pitches of a note or chord: one pitch makes it a note, several a chord, in the language of the score */
export function setPitches(texts: Texts, from: string, given: readonly Pitch[]): Edited {
  let pitches = given;
  const score = scoreOfTexts(texts);
  const [one] = named(score, [from]);
  if (!one || !MUSIC.has(one.event.kind) || one.event.kind === 'fullBarRest') {
    return nothing('that a pitch is set on');
  }
  if (!pitches.length) {
    return { refused: 'A note needs a pitch.' };
  }
  const { event, index } = one;
  const text = texts.get(event.from.file) ?? '';
  const at = durationAt(text, event);
  if (event.drums) {
    pitches = pitches.map(onDrum);
  }
  const names = pitches.map(pitch => spelled(pitch, score.language, event.drums));
  /* where the pitches are written, which they take the place of: the note, the chord, or the r of a rest */
  const start = event.from.start;
  const written = pitches.length > 1 ? `<${names.join(' ')}>` : present(names[0], 'names[0]');
  return settled(
    texts,
    [{ file: event.from.file, start, end: at.start, text: written }],
    new Map([[index, { pitches }]]),
    [index],
  );
}

/* makes the notes and chords named rests of the same duration, which is how a note is taken away from a bar */
export function toRests(texts: Texts, froms: readonly string[]): Edited {
  const events = named(scoreOfTexts(texts), froms).filter(one => PITCHED.has(one.event.kind));
  if (!events.length) {
    return nothing('with a pitch');
  }
  const splices = events.map(({ event }) => {
    const at = durationAt(texts.get(event.from.file) ?? '', event);
    return { file: event.from.file, start: event.from.start, end: at.start, text: 'r' };
  });
  return settled(
    texts,
    splices,
    new Map(events.map(({ index }) => [index, { pitches: [] }])),
    events.map(one => one.index),
  );
}

/* writes a mark after each note, chord or rest named: an articulation (-.), a dynamic (\f), a tie (~), the start or end
   of a slur or hairpin; one it has already is not written twice */
export function addMark(texts: Texts, froms: readonly string[], mark: string): Edited {
  const events = named(scoreOfTexts(texts), froms).filter(one => MUSIC.has(one.event.kind));
  if (!events.length) {
    return nothing('to mark');
  }
  const splices: Splice[] = [];
  for (const { event } of events) {
    const text = texts.get(event.from.file) ?? '';
    if (text.slice(event.from.start, event.from.end).includes(mark)) {
      continue;
    }
    splices.push({ file: event.from.file, start: event.from.end, end: event.from.end, text: mark });
  }
  if (!splices.length) {
    return { texts, changed: [], picked: froms };
  }
  return settled(
    texts,
    splices,
    new Map(),
    events.map(one => one.index),
  );
}

/* a slur from the first of the events named to the last, in the order they are written */
export function addSlur(texts: Texts, froms: readonly string[]): Edited {
  const events = named(scoreOfTexts(texts), froms)
    .filter(one => MUSIC.has(one.event.kind))
    .sort((a, b) => a.index - b.index);
  if (events.length < 2) {
    return { refused: 'A slur needs two notes or more selected.' };
  }
  const first = present(events[0], 'events[0]').event;
  const last = present(events.at(-1), 'events.at(-1)').event;
  if (first.from.file !== last.from.file) {
    return { refused: 'A slur is written in one file, and these notes are in two.' };
  }
  return settled(
    texts,
    [
      { file: first.from.file, start: first.from.end, end: first.from.end, text: '(' },
      { file: last.from.file, start: last.from.end, end: last.from.end, text: ')' },
    ],
    new Map(),
    events.map(one => one.index),
  );
}

/* takes marks away from the events named: those of a kind, those written as a text (-. or \\f), or every one */
export function removeMarks(
  texts: Texts,
  froms: readonly string[],
  which?: { kind?: string; written?: string },
): Edited {
  const events = named(scoreOfTexts(texts), froms);
  const splices = events.flatMap(({ event }) =>
    event.marks
      .filter(
        mark =>
          mark.kind !== 'beam' &&
          (!which?.kind || mark.kind === which.kind) &&
          (!which?.written ||
            (texts.get(mark.from.file) ?? '').slice(mark.from.start, mark.from.end) === which.written),
      )
      .map(mark => ({ file: mark.from.file, start: mark.from.start, end: mark.from.end, text: '' })),
  );
  if (!splices.length) {
    return { refused: 'What is selected has no such mark.' };
  }
  return settled(
    texts,
    splices,
    new Map(),
    events.map(one => one.index),
  );
}

/* the key that holds where an event is, in its voice: the last key before it, in fifths */
function keyBefore(score: Score, event: MusicEvent): number {
  for (const book of score.books) {
    for (const one of book.scores) {
      const voices = voicesOfGroup(one.music);
      for (const voice of voices) {
        const at = voice.events.indexOf(event);
        if (at < 0) {
          continue;
        }
        const key = voice.events
          .slice(0, at)
          .reverse()
          .find(other => other.kind === 'key');
        return key ? fifthsOf(key) : 0;
      }
    }
  }
  return 0;
}
export const voicesOfGroup = (
  group: Score['books'][number]['scores'][number]['music'],
): Array<{ events: MusicEvent[] }> =>
  group.children.flatMap(child => (child.type === 'group' ? voicesOfGroup(child) : child.voices));

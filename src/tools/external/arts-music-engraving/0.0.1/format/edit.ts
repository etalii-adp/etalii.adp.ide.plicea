/* The edits of a score as splices of its texts (etalii.adp spec 120, FR-011, FR-030 to FR-037): a duration, a pitch, a
   mark, a tie or a slur, a note made a rest, a note added. Each is written in the file and at the place the music is
   written in, in the form the place uses: the language of its pitch names, and its octaves as that place reads them,
   relative to the note before, fixed or absolute. Rather than know each of LilyPond's ways of reading an octave, an
   edit writes what it means, reads the score again, and corrects the octave marks of the first note that is not where
   it should be, the one edited or the one after it, until every note is where it was or is meant to be. So also
   whatever follows a note whose duration was implied keeps its duration, as the duration it took is written to it.
   A text that changes nothing else is what an edit leaves; what it cannot write so is refused, with why. */
import { keyAlterations, fifthsOf } from '../model/keys';
import { eventsOf, placeScore } from '../model/place';
import { add, mul, rational, same, sub, type Rational } from '../model/rational';
import type { Lyrics, MusicEvent, Pitch, Score, Staff, StaffGroup } from '../model/types';
import { drumAt, DRUMS, pitchOfDrum } from './drums';
import { marksOf, nameOf } from './pitch';
import { readScore } from './read';
import { readLily } from './syntax';
import { textOrder } from '../../../../../core/platform/order';
import { present } from '../../../../../core/platform/present';

/* the texts of a score by their path, '' for its own file */
export type Texts = ReadonlyMap<string, string>;

/* what an edit made: every text as it is now and the paths of those it changed; or why it was refused */
export type Edited =
  | {
      readonly texts: Texts;
      readonly changed: readonly string[];
      /* where the music the edit is of is written once it is made, which stays selected */
      readonly picked?: readonly string[];
      readonly refused?: undefined;
    }
  | { readonly refused: string; readonly texts?: undefined; readonly changed?: undefined; readonly picked?: undefined };

/* where a sign of the drawing is written: file:start:end, as the drawing carries it (data-from) */
export const fromKey = (event: { from: { file: string; start: number; end: number } }): string =>
  `${event.from.file}:${event.from.start}:${event.from.end}`;

/* the score of texts, as the designer and the service read it; the last few texts read are kept with their score, as
   an edit reads the score it starts from and the one it makes more than once, and the designer then draws the one it
   made; what is read is never changed */
const SCORES_KEPT = 8;
interface KeptScore {
  readonly score: Score;
  /* the files the score includes that are not among its texts */
  readonly missing: ReadonlySet<string>;
}
const scoresKept = new Map<string, KeptScore>();
const keyOf = (texts: Texts): string =>
  [...texts]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .flat()
    .join('\u0000');
/* The score the texts of a piece hold, read once and kept for a while. */
export function scoreOfTexts(texts: Texts): Score {
  const key = keyOf(texts);
  const kept = scoresKept.get(key);
  if (kept) {
    scoresKept.delete(key);
    scoresKept.set(key, kept);
    return kept.score;
  }
  const missing = new Set<string>();
  const score = placeScore(
    readScore(texts.get('') ?? '', path => {
      const text = texts.get(path);
      if (text === undefined) {
        missing.add(path);
      }
      return text;
    }),
  );
  scoresKept.set(key, { score, missing });
  if (scoresKept.size > SCORES_KEPT) {
    scoresKept.delete(present(scoresKept.keys().next().value, 'scoresKept.keys().next().value'));
  }
  return score;
}
/* the score of texts where it was read lately, and every file it includes that is not among them is one the reader
   would not have either */
export function keptScoreOf(texts: Texts, unread: (path: string) => boolean): Score | undefined {
  const kept = scoresKept.get(keyOf(texts));
  return kept && [...kept.missing].every(unread) ? kept.score : undefined;
}

/* every event of the score once, as it is written: by file, and where it starts there */
const writtenOf = new WeakMap<Score, MusicEvent[]>();
function written(score: Score): MusicEvent[] {
  const known = writtenOf.get(score);
  if (known) {
    return known;
  }
  /* by file, by where each starts: music a variable holds is placed once for each use of it */
  const files = new Map<string, Map<number, MusicEvent>>();
  for (const book of score.books) {
    for (const one of book.scores) {
      for (const event of eventsOf(one.music)) {
        if (event.kind === 'gap') {
          continue;
        }
        let starts = files.get(event.from.file);
        if (!starts) {
          files.set(event.from.file, (starts = new Map()));
        }
        /* a key of where it starts and ends, as numbers: no text is that long */
        const key = event.from.start * 1e8 + event.from.end;
        if (!starts.has(key)) {
          starts.set(key, event);
        }
      }
    }
  }
  const all: MusicEvent[] = [];
  for (const file of [...files.keys()].sort(textOrder)) {
    all.push(...[...present(files.get(file), 'files.get(file)').values()].sort((a, b) => a.from.start - b.from.start));
  }
  writtenOf.set(score, all);
  return all;
}
const MUSIC = new Set(['note', 'chord', 'rest', 'fullBarRest', 'spacer']);
const PITCHED = new Set(['note', 'chord']);

/* a splice of one text */
interface Splice {
  readonly file: string;
  readonly start: number;
  readonly end: number;
  readonly text: string;
}
/* the texts with splices made, each text from its end to its start so that every place still holds */
function spliced(texts: Texts, splices: readonly Splice[]): Map<string, string> {
  const out = new Map(texts);
  const ordered = [...splices].sort((a, b) => (a.file === b.file ? b.start - a.start : a.file < b.file ? -1 : 1));
  for (const one of ordered) {
    const text = out.get(one.file) ?? '';
    out.set(one.file, text.slice(0, one.start) + one.text + text.slice(one.end));
  }
  return out;
}

/* where the duration of an event is written, right after its pitch, its chord or its r, R or s; and whether it is */
function durationAt(text: string, event: MusicEvent): { start: number; end: number; written: boolean } {
  let at = event.from.start;
  if (event.kind === 'chord') {
    at = text.indexOf('>', event.notes?.at(-1)?.from.end ?? at) + 1;
  } else if (event.kind === 'note') {
    at = event.notes?.[0]?.from.end ?? at;
  } else {
    at += 1;
  }
  while (text[at] === '!' || text[at] === '?') {
    at++;
  }
  const found = /^(?:\d+|\\breve|\\longa|\\maxima)\.*(?:\s*\*\s*\d+(?:\/\d+)?)*/.exec(text.slice(at));
  return { start: at, end: at + (found?.[0].length ?? 0), written: !!found };
}
const DURATION_NAMES: Record<number, string> = { [-1]: '\\breve', [-2]: '\\longa', [-3]: '\\maxima' };
/* a duration as LilyPond writes it: 4, 8., \breve */
export const durationText = (log: number, dots: number): string =>
  (log >= 0 ? String(2 ** log) : (DURATION_NAMES[log] ?? '1')) + '.'.repeat(dots);

/* the pitch of a note as written, its name and its octave marks, apart */
function partsOf(text: string): { name: string; marks: number; tail: string } | undefined {
  const found = /^([a-zA-Z-]+?)([',]*)(=[',]*)?([!?]*)$/.exec(text);
  if (!found) {
    return undefined;
  }
  const marks = Array.from(present(found[2], 'found[2]')).reduce((sum, mark) => sum + (mark === "'" ? 1 : -1), 0);
  return { name: present(found[1], 'found[1]'), marks, tail: (found[3] ?? '') + present(found[4], 'found[4]') };
}
/* the drum nearest at or below a pitch, as it is drawn: what a note of a staff of drums becomes */
const onDrum = (pitch: Pitch): Pitch => pitchOfDrum(present(DRUMS.get(drumAt(pitch)), 'DRUMS.get(drumAt(pitch))'));
/* a pitch as it is written in a voice: by its name in the language of the score, or by the drum's name in \drummode,
   which has no octave */
const spelled = (pitch: Pitch, language: string, drums?: boolean): string =>
  drums ? drumAt(pitch) : nameOf(pitch, language);
const marksText = (marks: number): string => (marks >= 0 ? "'".repeat(marks) : ','.repeat(-marks));
const samePitch = (a: Pitch, b: Pitch): boolean => a.step === b.step && a.alter === b.alter && a.octave === b.octave;

/* what an edit means each event to be once it is made: its pitches, and its duration where it changes */
interface Meant {
  pitches?: readonly Pitch[];
  log?: number;
  dots?: number;
}

/* how an edit changes the order of the events as they are written: those it takes away, by their place before it,
   and those it adds, by their place after it, with what each is meant to be */
interface Shape {
  readonly removed?: ReadonlySet<number>;
  readonly inserted?: ReadonlyMap<number, Meant>;
  /* kinds of events that are not matched at all, as an edit of a clef, a key or a time writes or takes them away;
     the places of removed, inserted, meant and targets are then those among the other events */
  readonly beside?: ReadonlySet<string>;
  /* the places after the edit of what is picked, where not every event it adds */
  readonly picks?: readonly number[];
}
/* for each event after an edit, the event it was before it, or what it is meant to be where the edit added it */
type Planned = { readonly was: number } | { readonly added: Meant };
function planOf(count: number, shape: Shape): Planned[] {
  const plan: Planned[] = [];
  const inserted = shape.inserted ?? new Map<number, Meant>();
  let was = 0;
  const kept = (): void => {
    while (inserted.has(plan.length)) {
      plan.push({ added: present(inserted.get(plan.length), 'inserted.get(plan.length)') });
    }
  };
  for (; was < count; was++) {
    if (shape.removed?.has(was)) {
      continue;
    }
    kept();
    plan.push({ was });
  }
  kept();
  return plan;
}

/* Makes the splices, then reads the score again and writes the octave marks and durations of the notes that moved
   until each is as it was, or as meant. The events of the score are matched one to one in the order they are written,
   which no edit here changes but by the events its shape says it takes away or adds. */
function settled(
  texts: Texts,
  splices: readonly Splice[],
  meant: ReadonlyMap<number, Meant>,
  targets: readonly number[],
  shape: Shape = {},
): Edited {
  const matched = (events: readonly MusicEvent[]): readonly MusicEvent[] =>
    shape.beside ? events.filter(event => !present(shape.beside, 'shape.beside').has(event.kind)) : events;
  const before = matched(written(scoreOfTexts(texts)));
  const plan = planOf(before.length, shape);
  let now: Map<string, string> = spliced(texts, splices);
  for (let round = 0; round < 64; round++) {
    for (const path of new Set(splices.map(one => one.file))) {
      const fault = readLily(now.get(path) ?? '').fault;
      if (fault) {
        return { refused: `The change would leave ${path || 'the score'} no whole text of LilyPond: ${fault.message}` };
      }
    }
    const after = matched(written(scoreOfTexts(now)));
    if (after.length !== plan.length) {
      return { refused: 'The change would add or take away other music than it means to, and is not made.' };
    }
    const fix = firstWrong(before, after, meant, plan, now);
    if (fix === null) {
      return {
        texts: now,
        changed: [...now.keys()].filter(path => now.get(path) !== texts.get(path)),
        picked: (targets.length
          ? targets.map(target => plan.findIndex(one => 'was' in one && one.was === target))
          : (shape.picks ?? [...(shape.inserted?.keys() ?? [])])
        )
          .map(index => after[index])
          .filter((event): event is MusicEvent => !!event)
          .map(fromKey),
      };
    }
    if (!fix) {
      return {
        refused: 'The change cannot be written where the music is without changing other notes, and is not made.',
      };
    }
    now = spliced(now, [fix]);
  }
  return { refused: 'The change could not be written in the form of its place, and is not made.' };
}
/* the first event after an edit that is not as it was or as meant, and the splice that corrects it; null where every
   one is right, and undefined where the one that is wrong cannot be corrected */
function firstWrong(
  before: readonly MusicEvent[],
  after: readonly MusicEvent[],
  meant: ReadonlyMap<number, Meant>,
  plan: readonly Planned[],
  texts: Texts,
): Splice | null | undefined {
  for (let index = 0; index < after.length; index++) {
    const event = present(after[index], 'after[index]');
    const planned = present(plan[index], 'plan[index]');
    const was = 'was' in planned ? before[planned.was] : undefined;
    const wanted = 'was' in planned ? meant.get(planned.was) : planned.added;
    const text = texts.get(event.from.file) ?? '';
    /* the pitches: the first note out of place is moved by its octave marks */
    const pitches = wanted?.pitches ?? was?.notes?.map(note => note.pitch);
    if (pitches && event.notes) {
      for (const [at, note] of event.notes.entries()) {
        const want = pitches[at];
        if (!want || samePitch(want, note.pitch)) {
          continue;
        }
        if (want.step !== note.pitch.step || want.alter !== note.pitch.alter) {
          return undefined;
        }
        const parts = partsOf(text.slice(note.from.start, note.from.end));
        if (!parts || parts.tail.includes('=')) {
          return undefined;
        }
        return {
          file: event.from.file,
          start: note.from.start,
          end: note.from.end,
          text: parts.name + marksText(parts.marks + want.octave - note.pitch.octave) + parts.tail,
        };
      }
    }
    /* the duration: one that was implied and is another now is written as it was */
    const log = wanted?.log ?? was?.duration?.log;
    const dots = wanted?.dots ?? was?.duration?.dots;
    if (log !== undefined && event.duration && (event.duration.log !== log || event.duration.dots !== dots)) {
      const at = durationAt(text, event);
      if (at.written && !wanted) {
        return undefined;
      }
      return { file: event.from.file, start: at.start, end: at.end, text: durationText(log, dots ?? 0) };
    }
  }
  return null;
}

/* the events a list of signs names, as the score has them now, with their place in the order they are written */
function named(score: Score, froms: readonly string[]): Array<{ event: MusicEvent; index: number }> {
  const all = written(score);
  return froms
    .map(from => all.findIndex(event => fromKey(event) === from))
    .filter(index => index >= 0)
    .map(index => ({ event: present(all[index], 'all[index]'), index }));
}
const nothing = (what: string): Edited => ({ refused: `Nothing ${what} is selected.` });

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
function spacerOf(length: Rational): { text: string; meant: Meant } {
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
const voicesOfGroup = (group: Score['books'][number]['scores'][number]['music']): Array<{ events: MusicEvent[] }> =>
  group.children.flatMap(child => (child.type === 'group' ? voicesOfGroup(child) : child.voices));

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

/* the staves of a score, in every book, from the top */
function stavesOfGroup(group: StaffGroup): Staff[] {
  return group.children.flatMap(child => (child.type === 'group' ? stavesOfGroup(child) : [child]));
}
/* the staff a note, chord or rest is on */
export function staffOfEvent(score: Score, from: string): Staff | undefined {
  for (const book of score.books) {
    for (const one of book.scores) {
      for (const staff of stavesOfGroup(one.music)) {
        if (staff.voices.some(voice => voice.events.some(event => fromKey(event) === from))) {
          return staff;
        }
      }
    }
  }
  return undefined;
}
/* a verse of lyrics as it is written: from its first syllable to its last, on one line */
export function verseText(texts: Texts, lyrics: Lyrics): string {
  const first = lyrics.syllables[0];
  const last = lyrics.syllables.at(-1);
  if (!first || !last) {
    return '';
  }
  return (texts.get(first.from.file) ?? '').slice(first.from.start, last.from.end).replace(/\s+/g, ' ').trim();
}

/* The words of a verse of the staff a note is on (etalii.adp spec 120, User Story 4, T043), written as LilyPond's
   lyrics are: syllables apart, -- between the syllables of a word, __ where one is held, _ for a note that has none;
   each is sung to the next note of the voice the verse follows. A verse that is there is written anew where its
   syllables are; one more is written after the staff's music as \addlyrics, where that music is written right after
   \new Staff in the same file. */
export function setLyrics(texts: Texts, from: string, verse: number, words: string): Edited {
  const score = scoreOfTexts(texts);
  const staff = staffOfEvent(score, from);
  if (!staff) {
    return nothing('on a staff');
  }
  const said = words.replace(/\s+/g, ' ').trim();
  if (/[{}\\%#"]/.test(said)) {
    return { refused: 'Lyrics are words here, with -- between syllables, __ and _; no { }, \\, %, # or ".' };
  }
  const verses = staff.lyrics.filter(one => one.syllables.length);
  const index = named(score, [from])[0]?.index ?? -1;
  const at = verses[verse];
  if (at) {
    if (!said) {
      return { refused: 'A verse keeps at least one syllable: change it in the text to take it away.' };
    }
    const first = present(at.syllables[0], 'at.syllables[0]');
    const last = present(at.syllables.at(-1), 'at.syllables.at(-1)');
    if (first.from.file !== last.from.file) {
      return { refused: 'The verse is written in two files: change it in the text.' };
    }
    return settled(
      texts,
      [{ file: first.from.file, start: first.from.start, end: last.from.end, text: said }],
      new Map(),
      [index],
    );
  }
  if (verse !== verses.length) {
    return { refused: `The staff has ${verses.length} verses; the next is ${verses.length + 1}.` };
  }
  if (!said) {
    return { texts, changed: [], picked: [from] };
  }
  if (staff.ends === undefined) {
    return { refused: 'The music of this staff is not written right after \\new Staff: add its lyrics in the text.' };
  }
  /* after the verses that follow the staff's music, each \addlyrics after the one before */
  let after = staff.ends;
  const last = verses.at(-1)?.syllables.at(-1);
  if (last) {
    const text = texts.get(staff.from.file) ?? '';
    const close = last.from.file === staff.from.file ? text.indexOf('}', last.from.end) : -1;
    if (close < 0 || !/^\s*\\addlyrics\b/.test(text.slice(staff.ends, close))) {
      return { refused: 'The verses of this staff are not written after its music: add one in the text.' };
    }
    after = close + 1;
  }
  return settled(
    texts,
    [{ file: staff.from.file, start: after, end: after, text: ` \\addlyrics { ${said} }` }],
    new Map(),
    [index],
  );
}

/* The staff, the bar and the spans of a note (etalii.adp spec 120, FR-030, T034): the names and the clef of its staff,
   the key and the time from its bar on, and whether a slur, a hairpin or a text is above or below. Each is written
   where it is written already, and else where the staff or the bar starts in the voice of the note. */
const SIGNATURES = new Set(['clef', 'key', 'time']);

/* the staff, the voice and the event a sign names, and the place of the event among the music the edits match */
function placeOfEvent(
  score: Score,
  from: string,
): { staff: Staff; voice: Staff['voices'][number]; event: MusicEvent; index: number } | undefined {
  const staff = staffOfEvent(score, from);
  const voice = staff?.voices.find(one => one.events.some(event => fromKey(event) === from));
  const event = voice?.events.find(one => fromKey(one) === from);
  if (!staff || !voice || !event) {
    return undefined;
  }
  const index = written(score)
    .filter(one => !SIGNATURES.has(one.kind))
    .findIndex(one => fromKey(one) === from);
  return { staff, voice, event, index };
}
const quoted = (text: string): string => `"${text.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;

/* the name of a note's staff, or its short name, as \with { instrumentName = "..." } of its \new Staff writes it */
export function setStaffName(texts: Texts, from: string, which: 'instrument' | 'short', name: string): Edited {
  const score = scoreOfTexts(texts);
  const place = placeOfEvent(score, from);
  if (!place) {
    return nothing('on a staff');
  }
  const property = which === 'instrument' ? 'instrumentName' : 'shortInstrumentName';
  const { staff } = place;
  const text = texts.get(staff.from.file) ?? '';
  const rest = text.slice(staff.from.start);
  const opening = /^\\(?:new|context)\s+Staff(?:\s*=\s*(?:"[^"]*"|[A-Za-z]+))?/.exec(rest);
  if (!opening) {
    return { refused: 'This staff is made without \\new Staff, so it has no place to be named.' };
  }
  const withBlock = /^\s*\\with\s*\{/.exec(rest.slice(opening[0].length));
  const inside = staff.from.start + opening[0].length + (withBlock?.[0].length ?? 0);
  /* the \with block, to its closing brace */
  let depth = 1;
  let end = inside;
  while (withBlock && end < text.length && depth > 0) {
    if (text[end] === '{') {
      depth++;
    } else if (text[end] === '}') {
      depth--;
    }
    end++;
  }
  const found = withBlock
    ? new RegExp(`\\b${property}\\s*=\\s*#?("(?:[^"\\\\]|\\\\.)*")`).exec(text.slice(inside, end))
    : null;
  const splice: Splice = found
    ? {
        file: staff.from.file,
        start: inside + found.index + found[0].length - present(found[1], 'found[1]').length,
        end: inside + found.index + found[0].length,
        text: quoted(name),
      }
    : {
        file: staff.from.file,
        start: inside,
        end: inside,
        text: withBlock ? ` ${property} = ${quoted(name)}` : ` \\with { ${property} = ${quoted(name)} }`,
      };
  return settled(texts, [splice], new Map(), [place.index], { beside: SIGNATURES });
}

/* where a signature of a kind is written in the voice of a note: the last one before the note or with it, where
   the bar asks for the one at its start; or the first music of the voice, or of the bar, to write one before */
function signatureAt(
  voice: Staff['voices'][number],
  event: MusicEvent,
  kind: 'clef' | 'key' | 'time',
  inBar: boolean,
): { replace?: MusicEvent; before?: MusicEvent } {
  const events = voice.events;
  const at = events.indexOf(event);
  if (inBar) {
    const start = events.findIndex(one => one.bar === event.bar);
    for (
      let index = start;
      index >= 0 && index < events.length && present(events[index], 'events[index]').bar === event.bar;
      index++
    ) {
      const one = present(events[index], 'events[index]');
      if (one.kind === kind) {
        return { replace: one };
      }
      if (MUSIC.has(one.kind)) {
        return { before: one };
      }
    }
    return { before: events[start] };
  }
  for (let index = at; index >= 0; index--) {
    if (present(events[index], 'events[index]').kind === kind) {
      return { replace: events[index] };
    }
  }
  return { before: events.find(one => MUSIC.has(one.kind)) };
}
function signatureSplice(at: { replace?: MusicEvent; before?: MusicEvent }, text: string): Splice | undefined {
  if (at.replace) {
    return { file: at.replace.from.file, start: at.replace.from.start, end: at.replace.from.end, text };
  }
  if (at.before) {
    return { file: at.before.from.file, start: at.before.from.start, end: at.before.from.start, text: `${text} ` };
  }
  return undefined;
}

/* a clef as LilyPond reads it: a name of letters alone as it is, one with an octave mark (treble_8) in quotes, as
   LilyPond would read _8 as a fingering below */
const clefText = (clef: string): string => (/^[A-Za-z]+$/.test(clef) ? `\\clef ${clef}` : `\\clef "${clef}"`);
export const CLEFS = [
  'treble',
  'bass',
  'alto',
  'tenor',
  'soprano',
  'mezzosoprano',
  'baritone',
  'percussion',
  'treble_8',
  'bass_8',
];

/* the clef in force where a note is: the one written before it in its voice, or a new one at the voice's start */
export function setClef(texts: Texts, from: string, clef: string): Edited {
  if (!/^[A-Za-z_^0-9]+$/.test(clef)) {
    return { refused: `"${clef}" is no clef LilyPond knows.` };
  }
  const score = scoreOfTexts(texts);
  const place = placeOfEvent(score, from);
  if (!place) {
    return nothing('on a staff');
  }
  const splice = signatureSplice(signatureAt(place.voice, place.event, 'clef', false), clefText(clef));
  if (!splice) {
    return nothing('on a staff');
  }
  return settled(texts, [splice], new Map(), [place.index], { beside: SIGNATURES });
}

/* the key from a note's bar on: the one written at the start of the bar in its voice, or a new one there */
export function setKey(texts: Texts, from: string, tonic: Pitch, mode: 'major' | 'minor'): Edited {
  const score = scoreOfTexts(texts);
  const place = placeOfEvent(score, from);
  if (!place) {
    return nothing('on a staff');
  }
  const splice = signatureSplice(
    signatureAt(place.voice, place.event, 'key', true),
    `\\key ${nameOf({ ...tonic, octave: -1 }, score.language)} \\${mode}`,
  );
  if (!splice) {
    return nothing('on a staff');
  }
  return settled(texts, [splice], new Map(), [place.index], { beside: SIGNATURES });
}

/* the time from a note's bar on: the one written at the start of the bar in its voice, or a new one there */
export function setTime(texts: Texts, from: string, beats: number, unit: number): Edited {
  if (!Number.isInteger(beats) || beats < 1 || ![1, 2, 4, 8, 16, 32, 64].includes(unit)) {
    return { refused: `${beats}/${unit} is no time LilyPond writes.` };
  }
  const score = scoreOfTexts(texts);
  const place = placeOfEvent(score, from);
  if (!place) {
    return nothing('on a staff');
  }
  const splice = signatureSplice(signatureAt(place.voice, place.event, 'time', true), `\\time ${beats}/${unit}`);
  if (!splice) {
    return nothing('on a staff');
  }
  return settled(texts, [splice], new Map(), [place.index], { beside: SIGNATURES });
}

/* whether a slur, a hairpin, a text or a fingering of a note is above (^), below (_) or where LilyPond puts it (-) */
export function setDirection(texts: Texts, from: string, mark: string, direction: 'up' | 'down' | 'default'): Edited {
  const score = scoreOfTexts(texts);
  const place = placeOfEvent(score, from);
  const found = place?.event.marks.find(one => fromKey(one) === mark);
  if (!place || !found) {
    return nothing('with that mark');
  }
  const text = texts.get(found.from.file) ?? '';
  const sign = direction === 'up' ? '^' : direction === 'down' ? '_' : '-';
  const before = text[found.from.start - 1];
  const has = before === '^' || before === '_' || before === '-';
  /* a slur or a hairpin needs no sign where LilyPond places it */
  const written = direction === 'default' && !['text', 'fingering'].includes(found.kind) ? '' : sign;
  const splice: Splice = has
    ? { file: found.from.file, start: found.from.start - 1, end: found.from.start, text: written }
    : { file: found.from.file, start: found.from.start, end: found.from.start, text: written };
  if (!has && !written) {
    return { texts, changed: [], picked: [from] };
  }
  return settled(texts, [splice], new Map(), [place.index], { beside: SIGNATURES });
}

/* where a music expression that starts at an offset ends: \new and \context with their \with, braces, << >>, \relative,
   \fixed and \transpose with their pitches, a variable; strings and comments are passed over */
export function expressionEnd(text: string, at: number): number {
  const skip = (from: number): number => {
    let index = from;
    for (;;) {
      while (index < text.length && /\s/.test(present(text[index], 'text[index]'))) {
        index++;
      }
      if (text.startsWith('%{', index)) {
        const end = text.indexOf('%}', index + 2);
        index = end < 0 ? text.length : end + 2;
      } else if (text[index] === '%') {
        const end = text.indexOf('\n', index);
        index = end < 0 ? text.length : end + 1;
      } else {
        return index;
      }
    }
  };
  const word = (from: number): number => {
    let index = from;
    while (
      index < text.length &&
      /[\\A-Za-z0-9_.,'!?=-]/.test(present(text[index], 'text[index]')) &&
      !text.startsWith('<<', index)
    ) {
      if (index > from && text[index] === '\\') {
        break;
      }
      index++;
    }
    return index;
  };
  /* to the closing of what opens at from, by the depth of its own kind of bracket */
  const closing = (from: number, open: string, close: string): number => {
    let depth = 0;
    let index = from;
    while (index < text.length) {
      if (text[index] === '"') {
        index++;
        while (index < text.length && text[index] !== '"') {
          index += text[index] === '\\' ? 2 : 1;
        }
        index++;
        continue;
      }
      if (text[index] === '%') {
        index = skip(index);
        continue;
      }
      if (text.startsWith(open, index)) {
        depth++;
        index += open.length;
        continue;
      }
      if (text.startsWith(close, index)) {
        depth--;
        index += close.length;
        if (depth === 0) {
          return index;
        }
        continue;
      }
      index++;
    }
    return text.length;
  };
  const start = skip(at);
  if (text[start] === '{') {
    return closing(start, '{', '}');
  }
  if (text.startsWith('<<', start)) {
    return closing(start, '<<', '>>');
  }
  const command = /^\\[A-Za-z]+/.exec(text.slice(start))?.[0];
  if (command === '\\new' || command === '\\context') {
    let index = skip(start + command.length);
    index = word(index);
    const named = /^\s*=\s*(?:"(?:[^"\\]|\\.)*"|[A-Za-z]+)/.exec(text.slice(index));
    if (named) {
      index += named[0].length;
    }
    const withBlock = /^\s*\\with\s*/.exec(text.slice(index));
    if (withBlock) {
      index = closing(index + withBlock[0].length, '{', '}');
    }
    return expressionEnd(text, index);
  }
  if (command === '\\relative' || command === '\\fixed' || command === '\\transpose') {
    let index = start + command.length;
    const pitches = command === '\\transpose' ? 2 : command === '\\fixed' ? 1 : 0;
    for (let one = 0; one < pitches; one++) {
      index = word(skip(index));
    }
    /* \relative takes a pitch where one is written before its music */
    const next = skip(index);
    if (command === '\\relative' && /^[a-z]/.test(text.slice(next))) {
      index = word(next);
    }
    return expressionEnd(text, index);
  }
  return word(start);
}

/* the staves of a score and the groups at its top: each staff with the child of the score's music it is in */
function topOf(music: StaffGroup, staff: Staff): StaffGroup | Staff {
  return (
    music.children.find(child => child === staff || (child.type === 'group' && stavesOfGroup(child).includes(staff))) ??
    staff
  );
}

/* A staff for an instrument (Peter's ask, 2026-12-17): a \new Staff with its name and clef, the key the score starts
   in, and a bar of empty time for each bar of the score, written after the staff of what is selected (after the group
   that staff is in), or after the last staff; the staves are put in << >> where the score has one alone. */
export function addStaff(texts: Texts, near: string | undefined, instrument: string, clef: string): Edited {
  if (!/^[A-Za-z_^0-9]+$/.test(clef)) {
    return { refused: `"${clef}" is no clef LilyPond knows.` };
  }
  const score = scoreOfTexts(texts);
  const one = near
    ? score.books
        .flatMap(book => book.scores)
        .find(each => stavesOfGroup(each.music).some(staff => staff === staffOfEvent(score, near)))
    : score.books[0]?.scores[0];
  if (!one) {
    return { refused: 'The score has no music to add an instrument to.' };
  }
  const staves = stavesOfGroup(one.music);
  const staff = (near && staffOfEvent(score, near)) || staves.at(-1);
  if (!staff) {
    return { refused: 'The score has no staff to add an instrument after.' };
  }
  const top = topOf(one.music, staff);
  const file = top.from.file;
  const text = texts.get(file) ?? '';
  const start = top.from.start;
  let end = top.type === 'staff' && top.ends !== undefined ? top.ends : expressionEnd(text, start);
  /* lyrics added to the staff (\addlyrics after it) go with it into the << >> */
  for (
    let lyrics = /^\s*\\addlyrics\s*/.exec(text.slice(end));
    lyrics;
    lyrics = /^\s*\\addlyrics\s*/.exec(text.slice(end))
  ) {
    end = expressionEnd(text, end + lyrics[0].length);
  }
  /* the key the first staff starts in, as it is written */
  const first = staves[0]?.voices[0]?.events ?? [];
  const key = first.find(event => event.kind === 'key' && event.bar <= 1);
  const keyText = key && key.from.file === file ? text.slice(key.from.start, key.from.end) : '';
  /* a bar of empty time for each bar of the score */
  const bars = one.bars.length ? one.bars : [{ at: rational(0), time: '4/4', number: 1 }];
  const ends = [...bars.slice(1).map(bar => bar.at), one.length];
  const spacers = bars
    .map((bar, index) => sub(present(ends[index], 'ends[index]'), bar.at))
    .map(length => (length.n > 0 ? spacerOf(length).text : 's1'));
  const line = text.lastIndexOf('\n', start - 1) + 1;
  const indent = present(/^[ \t]*/.exec(text.slice(line)), '/^[ \\t]*/.exec(text.slice(line))')[0];
  /* drums are a \new DrumStaff of \drummode, which has no key and draws its own clef */
  const drums = clef === 'percussion';
  const opening = `\\new ${drums ? 'DrumStaff' : 'Staff'} \\with { instrumentName`;
  const staffText = drums
    ? `${opening} = ${quoted(instrument)} } \\drummode {\n` + `${indent}  ${spacers.join(' | ')} |\n${indent}}`
    : `${opening} = ${quoted(instrument)} } {\n` +
      `${indent}  ${clefText(clef)}${keyText ? ' ' + keyText : ''}\n` +
      `${indent}  ${spacers.join(' | ')} |\n${indent}}`;
  /* the staves are simultaneous: where the score's music is no << >> of its own, it is made one */
  const before = text.slice(0, start).trimEnd();
  const inside = one.music.children.length > 1 || before.endsWith('<<');
  const splice: Splice = inside
    ? { file, start: end, end, text: `\n${indent}${staffText}` }
    : {
        file,
        start,
        end,
        text: `<<\n${indent}  ${text.slice(start, end).replace(/\n/g, '\n  ')}\n${indent}  ${staffText.replace(/\n/g, '\n  ')}\n${indent}>>`,
      };
  /* the empty time added is matched by where it is written in the new text */
  const added = splice.start + splice.text.lastIndexOf(opening);
  const upto = splice.start + splice.text.length;
  const after = written(scoreOfTexts(spliced(texts, [splice]))).filter(event => !SIGNATURES.has(event.kind));
  const inserted = new Map<number, Meant>();
  after.forEach((event, index) => {
    if (event.from.file === file && event.from.start >= added && event.from.end <= upto && event.duration) {
      inserted.set(index, { log: event.duration.log, dots: event.duration.dots });
    }
  });
  return settled(texts, [splice], new Map(), [], {
    inserted,
    beside: SIGNATURES,
    picks: [...inserted.keys()].slice(0, 1),
  });
}

/* takes the staff of what is selected out of the score, with its music where it is written in it; the last staff
   stays */
export function removeStaff(texts: Texts, near: string): Edited {
  const score = scoreOfTexts(texts);
  const staff = staffOfEvent(score, near);
  if (!staff) {
    return nothing('on a staff');
  }
  const one = present(
    score.books.flatMap(book => book.scores).find(each => stavesOfGroup(each.music).includes(staff)),
    'score.books.flatMap(book => book.scores).find(each => sta...',
  );
  if (stavesOfGroup(one.music).length < 2) {
    return { refused: 'A score keeps its last staff.' };
  }
  const file = staff.from.file;
  const text = texts.get(file) ?? '';
  const end = staff.ends ?? expressionEnd(text, staff.from.start);
  /* from the line it starts on, where nothing else is on that line before it */
  const line = text.lastIndexOf('\n', staff.from.start - 1) + 1;
  const start = /^\s*$/.test(text.slice(line, staff.from.start)) ? Math.max(0, line - 1) : staff.from.start;
  const mine = new Set(staff.voices.flatMap(voice => voice.events).map(fromKey));
  const before = written(score).filter(event => !SIGNATURES.has(event.kind));
  const removed = new Set(before.flatMap((event, index) => (mine.has(fromKey(event)) ? [index] : [])));
  return settled(texts, [{ file, start, end, text: '' }], new Map(), [], { removed, beside: SIGNATURES });
}

/* the kinds an edit of whole music does not match one to one: everything but notes, chords, rests and empty time */
const NOT_MUSIC: ReadonlySet<string> = new Set([
  'clef',
  'key',
  'time',
  'partial',
  'bar',
  'repeat',
  'volta',
  'tempo',
  'mark',
  'break',
  'chordName',
  'figure',
  'timing',
]);
/* the notes, chords, rests and empty time of music written on its own, in absolute pitches (or as drums), in the order
   they are written, as the meaning an edit holds the music it writes to; or why it is no whole music */
function aloneOf(music: string, language: string, drums: boolean): MusicEvent[] | string {
  const text = `\\language "${language}"\n${drums ? '\\drums' : ''} {\n${music}\n}\n`;
  const fault = readLily(text).fault;
  if (fault) {
    return `The music is not whole LilyPond: ${fault.message}`;
  }
  const score = scoreOfTexts(new Map([['', text]]));
  const problem = score.problems.find(one => one.severity === 'error');
  if (problem) {
    return `The music is not whole LilyPond: ${problem.message}`;
  }
  return written(score).filter(event => MUSIC.has(event.kind));
}
/* how long music written on its own lasts, in whole notes; undefined where it is no whole music */
export function lengthOfMusic(music: string, language: string, drums: boolean): Rational | undefined {
  const events = aloneOf(music, language, drums);
  if (typeof events === 'string') {
    return undefined;
  }
  return events.filter(event => !event.grace).reduce((sum, event) => add(sum, event.length), rational(0));
}
function meantOf(music: string, language: string, drums: boolean): Meant[] | string {
  const events = aloneOf(music, language, drums);
  if (typeof events === 'string') {
    return events;
  }
  return events.map(event => ({
    pitches: event.notes?.map(note => note.pitch) ?? [],
    log: event.duration?.log,
    dots: event.duration?.dots,
  }));
}

/* Writes music in the place of the notes, chords, rests and empty time from one to another of a voice, as they are
   written one after another in one file, and of all that is written between them: the music is written in absolute
   pitches (c' is middle C), or by the drums' names in a voice of drums, with its own durations. Where the place reads
   pitches relatively, it is written inside \absolute; the music after it keeps its pitches and durations. */
export function writeMusic(texts: Texts, first: string, last: string, music: string): Edited {
  const score = scoreOfTexts(texts);
  const all = written(score).filter(event => !NOT_MUSIC.has(event.kind));
  const start = all.findIndex(event => fromKey(event) === first);
  const end = all.findIndex(event => fromKey(event) === last);
  if (start < 0 || end < start) {
    return nothing('to write over');
  }
  const from = present(all[start], 'all[start]');
  const to = present(all[end], 'all[end]');
  if (from.from.file !== to.from.file) {
    return { refused: 'That music is written in two files.' };
  }
  const drums = !!from.drums;
  const meant = meantOf(music, score.language, drums);
  if (typeof meant === 'string') {
    return { refused: meant };
  }
  if (!meant.length) {
    return { refused: 'The music has no notes, chords or rests.' };
  }
  const removed = new Set<number>();
  for (let index = start; index <= end; index++) {
    removed.add(index);
  }
  const inserted = new Map<number, Meant>(meant.map((one, at) => [start + at, one]));
  const shape: Shape = { removed, inserted, beside: NOT_MUSIC, picks: [start] };
  const splice = (text: string): Splice => ({ file: from.from.file, start: from.from.start, end: to.from.end, text });
  /* a bar check at its end where one follows it already is written once */
  const following = /^\s*\|/.test((texts.get(from.from.file) ?? '').slice(to.from.end));
  const plain = following ? music.trim().replace(/(?<!\s)\s*\|$/, '') : music.trim();
  if (drums) {
    return settled(texts, [splice(plain)], new Map(), [], shape);
  }
  /* as it is, where the place reads the pitches as written; else kept from the place's relative reading */
  const tried = spliced(texts, [splice(plain)]);
  const fault = readLily(tried.get(from.from.file) ?? '').fault;
  const now = fault ? [] : written(scoreOfTexts(tried)).filter(event => !NOT_MUSIC.has(event.kind));
  const asWritten =
    now.length === all.length - removed.size + meant.length &&
    meant.every((one, at) => {
      const notes = now[start + at]?.notes ?? [];
      return (
        notes.length === (one.pitches?.length ?? 0) &&
        notes.every((note, index) =>
          samePitch(
            note.pitch,
            present(present(one.pitches, 'one.pitches')[index], "present(one.pitches, 'one.pitches')[index]"),
          ),
        )
      );
    });
  return settled(texts, [splice(asWritten ? plain : `\\absolute { ${plain} }`)], new Map(), [], shape);
}

/* an event as writeMusic takes it: a note or chord in absolute pitches (or as its drums), every duration written, with
   its marks as they are written; a sign (a clef, a key, a bar line) as it is written */
function absoluteText(text: string, event: MusicEvent, language: string): string {
  const own = text.slice(event.from.start, event.from.end);
  if (!MUSIC.has(event.kind)) {
    return own;
  }
  const at = durationAt(text, event);
  const duration = at.written ? '' : durationText(event.duration?.log ?? 2, event.duration?.dots ?? 0);
  const tail = duration + text.slice(at.start, event.from.end);
  const noteText = (note: NonNullable<MusicEvent['notes']>[number]): string =>
    (event.drums ? (note.drum ?? drumAt(note.pitch)) : nameOf(note.pitch, language) + marksOf(note.pitch.octave)) +
    (note.accidental === 'forced' ? '!' : note.accidental === 'cautionary' ? '?' : '');
  if (event.kind === 'note') {
    return noteText(present(present(event.notes, 'event.notes')[0], "present(event.notes, 'event.notes')[0]")) + tail;
  }
  if (event.kind === 'chord') {
    return `<${present(event.notes, 'event.notes').map(noteText).join(' ')}>${tail}`;
  }
  return text.slice(event.from.start, at.start) + tail;
}
/* The music of events of one voice, bar by bar, as writeMusic takes it again: absolute pitches, every duration written,
   tuplets and grace notes as LilyPond writes them. */
export function musicOf(
  texts: Texts,
  events: readonly MusicEvent[],
  language: string,
): Array<{ bar: number; text: string }> {
  const bars: Array<{ bar: number; text: string }> = [];
  let parts: string[] = [];
  let tuplet: { factor: Rational; parts: string[] } | undefined;
  const close = (): void => {
    if (tuplet) {
      parts.push(`\\tuplet ${tuplet.factor.d}/${tuplet.factor.n} { ${tuplet.parts.join(' ')} }`);
    }
    tuplet = undefined;
  };
  let bar: number | undefined;
  for (const event of events) {
    if (event.kind === 'gap') {
      continue;
    }
    if (bar !== undefined && event.bar !== bar) {
      close();
      bars.push({ bar, text: parts.join(' ') });
      parts = [];
    }
    bar = event.bar;
    const text = texts.get(event.from.file) ?? '';
    const one = (event.grace ? '\\grace ' : '') + absoluteText(text, event, language);
    const factor = event.duration?.factor;
    const scaled = factor && !same(factor, rational(1)) && !text.slice(event.from.start, event.from.end).includes('*');
    if (scaled && tuplet && same(tuplet.factor, factor)) {
      tuplet.parts.push(one);
    } else {
      close();
      if (scaled) {
        tuplet = { factor, parts: [one] };
      } else {
        parts.push(one);
      }
    }
  }
  close();
  if (parts.length) {
    bars.push({ bar: bar ?? 1, text: parts.join(' ') });
  }
  return bars;
}

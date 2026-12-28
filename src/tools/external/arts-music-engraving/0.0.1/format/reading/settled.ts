/* The text of a score with a change of it written in: the splices, and the check that what is read back is what was
   meant. */
import type { MusicEvent, Pitch, Score } from '../types';
import { eventsOf, placeScore } from '../place-score';
import { readScore } from './read-score';
import { present } from '../../../../../../core/platform/present';
import { textOrder } from '../../../../../../core/platform/texts/order';
import { DRUMS, drumAt, pitchOfDrum } from '../drums';
import { nameOf } from '../pitch';
import { readLily } from './syntax';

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
/* The text a change leaves, with what was read of it. */
export function written(score: Score): MusicEvent[] {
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
          starts = new Map();
          files.set(event.from.file, starts);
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
export const MUSIC: ReadonlySet<string> = new Set(['note', 'chord', 'rest', 'fullBarRest', 'spacer']);
export const PITCHED: ReadonlySet<string> = new Set(['note', 'chord']);

/* a splice of one text */
export interface Splice {
  readonly file: string;
  readonly start: number;
  readonly end: number;
  readonly text: string;
}
/* the texts with splices made, each text from its end to its start so that every place still holds */
export function spliced(texts: Texts, splices: readonly Splice[]): Map<string, string> {
  const out = new Map(texts);
  const ordered = [...splices].sort((a, b) => (a.file === b.file ? b.start - a.start : a.file < b.file ? -1 : 1));
  for (const one of ordered) {
    const text = out.get(one.file) ?? '';
    out.set(one.file, text.slice(0, one.start) + one.text + text.slice(one.end));
  }
  return out;
}

/* where the duration of an event is written, right after its pitch, its chord or its r, R or s; and whether it is */
export function durationAt(text: string, event: MusicEvent): { start: number; end: number; written: boolean } {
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
export function partsOf(text: string): { name: string; marks: number; tail: string } | undefined {
  const found = /^([a-zA-Z-]+?)([',]*)(=[',]*)?([!?]*)$/.exec(text);
  if (!found) {
    return undefined;
  }
  const marks = Array.from(present(found[2], 'found[2]')).reduce((sum, mark) => sum + (mark === "'" ? 1 : -1), 0);
  return { name: present(found[1], 'found[1]'), marks, tail: (found[3] ?? '') + present(found[4], 'found[4]') };
}
/* the drum nearest at or below a pitch, as it is drawn: what a note of a staff of drums becomes */
export const onDrum = (pitch: Pitch): Pitch =>
  pitchOfDrum(present(DRUMS.get(drumAt(pitch)), 'DRUMS.get(drumAt(pitch))'));
/* a pitch as it is written in a voice: by its name in the language of the score, or by the drum's name in \drummode,
   which has no octave */
export const spelled = (pitch: Pitch, language: string, drums?: boolean): string =>
  drums ? drumAt(pitch) : nameOf(pitch, language);
export const marksText = (marks: number): string => (marks >= 0 ? "'".repeat(marks) : ','.repeat(-marks));
export const samePitch = (a: Pitch, b: Pitch): boolean =>
  a.step === b.step && a.alter === b.alter && a.octave === b.octave;

/* what an edit means each event to be once it is made: its pitches, and its duration where it changes */
export interface Meant {
  pitches?: readonly Pitch[];
  log?: number | undefined;
  dots?: number | undefined;
}

/* how an edit changes the order of the events as they are written: those it takes away, by their place before it,
   and those it adds, by their place after it, with what each is meant to be */
export interface Shape {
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
export function settled(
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

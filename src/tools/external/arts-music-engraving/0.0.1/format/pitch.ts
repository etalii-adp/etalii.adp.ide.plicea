/* The pitches of LilyPond (etalii.adp spec 120, FR-011): the names of notes in each language LilyPond 2.26 knows, their
   octave marks, and \relative, \fixed and \transpose. */
import type { Pitch } from '../model/types';
import { present } from '../../../../../core/platform/present';

/* the step of each name, from c (0) to b (6), and the endings of the alterations, per language */
interface Language {
  readonly steps: Readonly<Record<string, number>>;
  readonly endings: ReadonlyArray<readonly [string, number]>;
  /* names that do not follow the rule, as as and es in Dutch */
  readonly more?: Readonly<Record<string, readonly [number, number]>>;
}
const DUTCH_ENDINGS = [
  ['', 0],
  ['is', 0.5],
  ['isis', 1],
  ['es', -0.5],
  ['eses', -1],
  ['ih', 0.25],
  ['eh', -0.25],
  ['isih', 0.75],
  ['eseh', -0.75],
] as const;
const SOLFEGE = { do: 0, re: 1, mi: 2, fa: 3, sol: 4, la: 5, si: 6 } as const;
const ROMANCE = [
  ['', 0],
  ['d', 0.5],
  ['dd', 1],
  ['x', 1],
  ['b', -0.5],
  ['bb', -1],
  ['sd', 0.25],
  ['sb', -0.25],
  ['dsd', 0.75],
  ['bsb', -0.75],
] as const;
const LANGUAGES: Record<string, Language> = {
  nederlands: {
    steps: { c: 0, d: 1, e: 2, f: 3, g: 4, a: 5, b: 6 },
    endings: DUTCH_ENDINGS,
    more: {
      as: [5, -0.5],
      ases: [5, -1],
      es: [2, -0.5],
      eses: [2, -1],
      aeh: [5, -0.25],
      ees: [2, -0.5],
      aes: [5, -0.5],
      eeses: [2, -1],
      aeses: [5, -1],
    },
  },
  english: {
    steps: { c: 0, d: 1, e: 2, f: 3, g: 4, a: 5, b: 6 },
    endings: [
      ['', 0],
      ['s', 0.5],
      ['-sharp', 0.5],
      ['ss', 1],
      ['x', 1],
      ['-sharpsharp', 1],
      ['f', -0.5],
      ['-flat', -0.5],
      ['ff', -1],
      ['-flatflat', -1],
      /* the forms of LilyPond before 2.18, which scores still use */
      ['sharp', 0.5],
      ['sharpsharp', 1],
      ['flat', -0.5],
      ['flatflat', -1],
      ['qs', 0.25],
      ['qf', -0.25],
      ['tqs', 0.75],
      ['tqf', -0.75],
    ],
  },
  deutsch: {
    steps: { c: 0, d: 1, e: 2, f: 3, g: 4, a: 5, h: 6 },
    endings: DUTCH_ENDINGS,
    more: { b: [6, -0.5], heses: [6, -1], as: [5, -0.5], ases: [5, -1], es: [2, -0.5], eses: [2, -1] },
  },
  norsk: {
    steps: { c: 0, d: 1, e: 2, f: 3, g: 4, a: 5, h: 6 },
    endings: [...DUTCH_ENDINGS, ['iss', 0.5], ['ississ', 1], ['ess', -0.5], ['essess', -1]],
    more: { b: [6, -0.5], bes: [6, -1], bess: [6, -1], as: [5, -0.5], ass: [5, -0.5], es: [2, -0.5], ess: [2, -0.5] },
  },
  suomi: {
    steps: { c: 0, d: 1, e: 2, f: 3, g: 4, a: 5, h: 6 },
    endings: DUTCH_ENDINGS,
    more: { b: [6, -0.5], bes: [6, -1], as: [5, -0.5], ases: [5, -1], es: [2, -0.5], eses: [2, -1] },
  },
  svenska: {
    steps: { c: 0, d: 1, e: 2, f: 3, g: 4, a: 5, h: 6 },
    endings: [
      ['', 0],
      ['iss', 0.5],
      ['ississ', 1],
      ['ess', -0.5],
      ['essess', -1],
    ],
    more: { b: [6, -0.5], bess: [6, -1], ass: [5, -0.5], assess: [5, -1], ess: [2, -0.5], essess: [2, -1] },
  },
  italiano: { steps: SOLFEGE, endings: ROMANCE },
  catalan: { steps: SOLFEGE, endings: [...ROMANCE, ['s', 0.5], ['ss', 1]] },
  espanol: { steps: SOLFEGE, endings: [...ROMANCE, ['s', 0.5], ['ss', 1]] },
  portugues: { steps: SOLFEGE, endings: [...ROMANCE, ['s', 0.5], ['ss', 1], ['sqt', 0.75], ['bqt', -0.75]] },
  francais: { steps: { ...SOLFEGE, ré: 1 }, endings: [...ROMANCE, ['sd', 0.25], ['dsd', 0.75]] },
  vlaams: {
    steps: SOLFEGE,
    endings: [
      ['', 0],
      ['k', 0.5],
      ['kk', 1],
      ['b', -0.5],
      ['bb', -1],
    ],
  },
};
/* the other names LilyPond gives the languages */
const ALIASES: Record<string, string> = {
  català: 'catalan',
  español: 'espanol',
  français: 'francais',
  portuguese: 'portugues',
};

const tables = new Map<string, Map<string, readonly [number, number]>>();
/* the names of the notes of a language, each with its step and alteration; undefined for a language LilyPond lacks */
export function namesOf(language: string): Map<string, readonly [number, number]> | undefined {
  const called = ALIASES[language] ?? language;
  const given = LANGUAGES[called];
  if (!given) {
    return undefined;
  }
  let table = tables.get(called);
  if (!table) {
    table = new Map();
    for (const [name, step] of Object.entries(given.steps)) {
      for (const [ending, alter] of given.endings) {
        table.set(name + ending, [step, alter]);
      }
    }
    for (const [name, value] of Object.entries(given.more ?? {})) {
      table.set(name, value);
    }
    tables.set(called, table);
  }
  return table;
}
export const knownLanguage = (language: string): boolean => !!namesOf(language);

/* the pitch a name and its octave marks write, as LilyPond reads it outside \relative: c is the octave below middle c */
export function pitchOf(name: string, marks: number, language: string): Pitch | undefined {
  const found = namesOf(language)?.get(name);
  return found ? { step: found[0], alter: found[1], octave: marks - 1 } : undefined;
}

const SEMITONES = [0, 2, 4, 5, 7, 9, 11];
/* the pitch in semitones from middle c, and in steps */
export const semitones = (pitch: Pitch): number =>
  pitch.octave * 12 + present(SEMITONES[pitch.step], 'SEMITONES[pitch.step]') + pitch.alter * 2;
export const steps = (pitch: Pitch): number => pitch.octave * 7 + pitch.step;

/* the pitch a note of \relative is: the one of its step nearest the one before (within a fourth), moved by its marks */
export function relativeTo(before: Pitch, step: number, alter: number, marks: number): Pitch {
  let diff = step - before.step;
  if (diff > 3) {
    diff -= 7;
  }
  if (diff < -3) {
    diff += 7;
  }
  const at = steps(before) + diff + marks * 7;
  return { step, alter, octave: Math.floor(at / 7) };
}

/* a pitch moved by the interval from one pitch to another, keeping its spelling as LilyPond does */
export function transposed(pitch: Pitch, from: Pitch, to: Pitch): Pitch {
  const at = steps(pitch) + steps(to) - steps(from);
  const octave = Math.floor(at / 7);
  const step = at - octave * 7;
  const want = semitones(pitch) + semitones(to) - semitones(from);
  const alter = (want - (octave * 12 + present(SEMITONES[step], 'SEMITONES[step]'))) / 2;
  return { step, alter, octave };
}

/* the name of a pitch in a language, with its octave marks as absolute pitch writes them, for an edit (FR-011) */
export function nameOf(pitch: Pitch, language: string): string {
  const table = namesOf(language) ?? present(namesOf('nederlands'), "namesOf('nederlands')");
  let best = '';
  for (const [name, [step, alter]] of table) {
    if (step === pitch.step && alter === pitch.alter && (!best || name.length < best.length)) {
      best = name;
    }
  }
  return best || 'c';
}
export const marksOf = (octave: number): string => (octave >= 0 ? "'".repeat(octave + 1) : ','.repeat(-octave - 1));

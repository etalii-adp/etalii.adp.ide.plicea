/* One tone of a score as it is played: when, how long, how high and how loud. */
import type { Rational } from '../../format/rational';
import { present } from '../../../../../../core/platform/present';
import type { Staff, StaffGroup } from '../../format/types';

/* one note to sound: when it starts and how long it lasts in whole notes, its pitch in semitones from middle C, the
   program of General MIDI its staff plays and how hard it is played, from 1 to 127 */
export interface Tone {
  readonly at: Rational;
  readonly length: Rational;
  readonly pitch: number;
  readonly program: number;
  /* the key of General MIDI's drums it is played at, where it is a drum */
  readonly drum?: number;
  readonly velocity: number;
  /* how much of its length it sounds: less for a staccato note */
  readonly held: number;
}

/* the words of a tempo and the quarter notes a minute they mean, where no number is written */
const WORDS: ReadonlyArray<readonly [RegExp, number]> = [
  [/grave/i, 40],
  [/largo|lento/i, 52],
  [/larghetto|adagio/i, 66],
  [/andantino/i, 88],
  [/andante/i, 80],
  [/moderato/i, 104],
  [/allegretto/i, 112],
  [/prestissimo/i, 200],
  [/presto/i, 176],
  [/vivace|vivo/i, 156],
  [/allegro/i, 132],
];
export const QUARTERS = 96;

/* the quarter notes a minute of a tempo mark: its number where it has one, else its words */
export function quartersOf(mark: string): number | undefined {
  const given = /\((\d+)(\.*)\s*=\s*(\d+)/.exec(mark);
  if (given) {
    const beat = (4 / Number(given[1])) * (2 - 0.5 ** present(given[2], 'given[2]').length);
    return Number(given[3]) * beat;
  }
  return WORDS.find(([words]) => words.test(mark))?.[1];
}

/* a staff as it is played: the name of its instrument, its own or that of the groups around it (a piano's two staves
   are named by their PianoStaff), its midiInstrument, how far it sounds from where it is written, and the piano it is a
   staff of, whose pedal holds the notes of both */
export interface Played {
  readonly staff: Staff;
  readonly instrument?: string | undefined;
  readonly midi?: string | undefined;
  readonly transpose: number;
  readonly piano?: StaffGroup | undefined;
}

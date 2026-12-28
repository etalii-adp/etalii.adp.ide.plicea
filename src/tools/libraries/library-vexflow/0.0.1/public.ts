/* What other tools may use of VexFlow on either side without the library (etalii.adp spec 120, research R2): the signs
   of one system, as plain data an engraver writes and client/public.ts draws. Every length is in staff spaces, the
   distance between two lines of a staff; x is from the left of the system and y from its top, growing downwards. */

/* a pitch as a staff writes it: its step (0 = c to 6 = b) and octave (0 = the octave of middle c) */
export interface SignPitch {
  readonly step: number;
  readonly octave: number;
  /* the accidental drawn before it, where one is: in whole tones, as 0.5 is a sharp and -1 a double flat */
  readonly accidental?: number | undefined;
  /* an accidental in brackets, as a reminder */
  readonly cautionary?: boolean | undefined;
  /* a head other than the round one: a cross, as cymbals and hi-hats have */
  readonly head?: 'cross' | undefined;
}

export type Clef =
  | 'treble'
  | 'bass'
  | 'alto'
  | 'tenor'
  | 'soprano'
  | 'mezzo-soprano'
  | 'baritone-c'
  | 'baritone-f'
  | 'subbass'
  | 'french'
  | 'percussion'
  | 'treble_8'
  | 'bass_8'
  | 'treble^8';

/* a note, a chord or a rest: one sign of a voice at one place */
export interface NoteSign {
  readonly id: string;
  /* where its text is, written on its drawing as data-from so that a click finds it again */
  readonly from?: string;
  /* the left of its note head, or of its rest */
  readonly x: number;
  /* its pitches, low to high; none for a rest */
  readonly pitches: readonly SignPitch[];
  /* its kind of note: -1 a breve, 0 a whole note, 1 a half, 2 a quarter, 3 an eighth, up to 7 */
  readonly log: number;
  readonly dots: number;
  readonly rest?: boolean;
  /* a rest that fills a bar, drawn in the middle of it, with the number of bars it stands for above it where more */
  readonly barRest?: { readonly bars: number; readonly width: number };
  /* a word in the place of a note, as the name of a chord is on a staff of chord names */
  readonly word?: string;
  /* empty time (a spacer), drawn as nothing but a place of that width a click finds, filled lightly where marked */
  readonly space?: { readonly width: number };
  readonly stem?: 'up' | 'down';
  readonly grace?: boolean;
  /* signs above or below it: SMuFL names of articulations and ornaments ('articStaccatoAbove', 'fermataAbove', ...) */
  readonly articulations?: ReadonlyArray<{ readonly glyph: string; readonly above: boolean }>;
  /* a dynamic below it, as LilyPond writes one ('p', 'mf', 'sfz') */
  readonly dynamic?: string;
  /* words above or below it */
  readonly texts?: ReadonlyArray<{ readonly text: string; readonly above: boolean; readonly italic?: boolean }>;
  /* the syllables under it, one per verse */
  readonly lyrics?: ReadonlyArray<{ readonly text: string; readonly hyphen?: boolean; readonly extender?: boolean }>;
  /* strokes across its stem: 1 to 4 */
  readonly tremolo?: number;
}

/* what joins signs: by the ids of the notes at its ends, or of every note it holds */
export type SpanSign =
  | { readonly kind: 'beam'; readonly notes: readonly string[] }
  | {
      readonly kind: 'tie' | 'slur' | 'phrasingSlur';
      readonly from: string;
      readonly to?: string | undefined;
      readonly above?: boolean | undefined;
    }
  | {
      readonly kind: 'tuplet';
      readonly notes: readonly string[];
      readonly actual: number;
      readonly normal: number;
      readonly bracket?: boolean;
    }
  | { readonly kind: 'crescendo' | 'decrescendo'; readonly from: string; readonly to?: string };

export type BarLine = 'single' | 'double' | 'end' | 'repeatBegin' | 'repeatEnd' | 'repeatBoth' | 'dashed' | 'none';

/* a change of clef, key or time inside the system, before the sign at x */
export interface ChangeSign {
  readonly x: number;
  readonly clef?: Clef | undefined;
  /* a key as fifths: 2 is two sharps, -3 three flats */
  readonly key?: number | undefined;
  readonly time?: string | undefined;
}

export interface StaffSign {
  readonly id: string;
  readonly from?: string;
  /* the top line */
  readonly y: number;
  /* the lines of the staff: 5 unless one says else */
  readonly lines?: number;
  /* what it starts with, at its left */
  readonly clef?: Clef;
  readonly key?: number | undefined;
  readonly time?: string | undefined;
  /* the name at its left */
  readonly name?: string | undefined;
  /* the bar lines after the start, by their x */
  readonly bars: ReadonlyArray<{ readonly x: number; readonly line: BarLine; readonly number?: number }>;
  readonly changes?: readonly ChangeSign[];
  /* its voices, each its notes in order */
  readonly voices: ReadonlyArray<readonly NoteSign[]>;
  readonly spans?: readonly SpanSign[];
  /* a staff of words alone, or of chord names, draws no lines */
  readonly bare?: boolean;
}

/* one line of music across the page */
export interface SystemSign {
  readonly width: number;
  /* where the staves begin, after their names */
  readonly left: number;
  readonly staves: readonly StaffSign[];
  /* braces and brackets on the left, from one staff to another by their indexes */
  readonly groups?: ReadonlyArray<{
    readonly kind: 'brace' | 'bracket' | 'line';
    readonly from: number;
    readonly to: number;
    readonly name?: string | undefined;
  }>;
  /* the number of the first bar, written above it */
  readonly firstBar?: number;
}

/* the box a sign was drawn in, in staff spaces */
export interface SignBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

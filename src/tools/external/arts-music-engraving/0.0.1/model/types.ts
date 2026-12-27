/* The model of a score (etalii.adp spec 120, data-model.md): what the reader (format/read.ts) makes of the files of a
   score, and what the engraver draws. It is never stored: the files are. Every part keeps where it is written (From),
   so that a selection, an edit and a problem point to the same text. */
import type { Rational } from './rational';

/* where something is written: the file by its path from the score's own folder ('' for the score's file), its offsets,
   and its line and column from 1 */
export interface From {
  readonly file: string;
  readonly start: number;
  readonly end: number;
  readonly line: number;
  readonly column: number;
}

/* a pitch as LilyPond has it: the step from c (0) to b (6), the alteration in whole tones (a sharp is 1/2, a quarter
   tone 1/4), and the octave, 0 for the one from middle c (c') */
export interface Pitch {
  readonly step: number;
  readonly alter: number;
  readonly octave: number;
}

/* a duration: its log (0 a whole note, 1 a half, -1 a breve), its dots, and what multiplies it (a tuplet, a *2/3) */
export interface Duration {
  readonly log: number;
  readonly dots: number;
  readonly factor: Rational;
}

export type MarkKind =
  | 'tie'
  | 'slur'
  | 'phrasingSlur'
  | 'beam'
  | 'articulation'
  | 'ornament'
  | 'fermata'
  | 'dynamic'
  | 'hairpin'
  | 'text'
  | 'fingering'
  | 'tremolo';
export type Direction = 'up' | 'down' | 'default';

/* what is written on a note or a rest: an articulation, a dynamic, the start or end of a slur or a hairpin, a text */
export interface Mark {
  readonly kind: MarkKind;
  /* what it is: 'staccato', 'f', 'start', 'end', '<', the text */
  readonly value: string;
  readonly direction: Direction;
  readonly from: From;
}

export type EventKind =
  | 'note'
  | 'chord'
  | 'rest'
  | 'fullBarRest'
  | 'spacer'
  | 'clef'
  | 'key'
  | 'time'
  | 'partial'
  | 'bar'
  | 'repeat'
  | 'volta'
  | 'tempo'
  | 'mark'
  | 'break'
  | 'chordName'
  | 'figure'
  /* what changes how bars are counted: cadenzaOn, cadenzaOff, barNumber=58 */
  | 'timing'
  | 'gap';

/* a note of a chord: its pitch, and how its accidental is asked for (! forced, ? cautionary) */
export interface Note {
  readonly pitch: Pitch;
  readonly accidental?: 'forced' | 'cautionary' | undefined;
  readonly tie: boolean;
  /* the drum it is, as \drummode names it (bd, sn, hh), drawn at its place on a staff of drums */
  readonly drum?: string;
  readonly from: From;
}

/* one thing in a voice at a moment */
export interface MusicEvent {
  readonly kind: EventKind;
  /* when it starts, as a fraction of a whole note from the start of the music, and how long it lasts */
  readonly at: Rational;
  readonly length: Rational;
  readonly duration?: Duration | undefined;
  readonly notes?: readonly Note[] | undefined;
  readonly marks: readonly Mark[];
  readonly grace: boolean;
  /* what a clef, key, time, bar, mark, tempo, chord name or figure says, and the name of a construct of a gap */
  readonly value?: string | undefined;
  /* how many bars a rest of whole bars lasts */
  bars?: number | undefined;
  /* the bar it starts in: 1 for the first whole bar, 0 for an upbeat before it */
  bar: number;
  /* written in \drummode, where notes are drums */
  readonly drums?: boolean | undefined;
  readonly from: From;
}

export interface Voice {
  readonly id: string;
  readonly events: MusicEvent[];
  /* which of the voices of a staff it is (1 and 3 stems up, 2 and 4 down), 0 where it is the only one */
  role: number;
  /* a voice that is not drawn (NullVoice), which lyrics follow */
  readonly hidden?: boolean | undefined;
  /* one of two parts \partCombine sets on one staff, whose rests LilyPond shows by rules of its own */
  combined?: boolean;
  /* the variable or the file it is written in, where it is not the score's own file */
  readonly defined?: string;
}

/* one verse of lyrics under a staff: its syllables, each with the hyphen or the extender after it */
export interface Syllable {
  readonly text: string;
  readonly hyphen: boolean;
  readonly extender: boolean;
  /* a syllable with a duration of its own, as lyrics without \lyricsto have */
  readonly length?: Rational | undefined;
  readonly from: From;
}
export interface Lyrics {
  /* the voice it follows, where it follows one; else its syllables have lengths of their own */
  readonly voice?: string | undefined;
  readonly syllables: Syllable[];
  stanza?: string;
  /* where its first syllable starts */
  readonly at: Rational;
}

export type StaffKind =
  'Staff' | 'RhythmicStaff' | 'DrumStaff' | 'TabStaff' | 'ChordNames' | 'FiguredBass' | 'Dynamics';
export interface Staff {
  readonly type: 'staff';
  readonly id: string;
  readonly kind: StaffKind;
  instrument?: string | undefined;
  shortInstrument?: string | undefined;
  /* the instrument of General MIDI the score asks it to sound as (midiInstrument) */
  midi?: string | undefined;
  /* the semitones its written music sounds away from where it is written (\transposition) */
  transpose?: number;
  readonly voices: Voice[];
  readonly lyrics: Lyrics[];
  readonly from: From;
  /* where the music of the staff ends, where it is written right after \new Staff, in the same file */
  readonly ends?: number | undefined;
}
export type GroupKind = 'StaffGroup' | 'PianoStaff' | 'GrandStaff' | 'ChoirStaff' | 'none';
export interface StaffGroup {
  readonly type: 'group';
  readonly kind: GroupKind;
  instrument?: string | undefined;
  shortInstrument?: string | undefined;
  midi?: string | undefined;
  transpose?: number;
  readonly children: Array<StaffGroup | Staff>;
  readonly from: From;
}

export type Headers = Record<string, string>;
export interface Paper {
  size?: string | undefined;
  landscape?: boolean | undefined;
  staffSize?: number | undefined;
  readonly values: Record<string, string>;
}

/* a book of the score: a \book, a \bookpart, or a \score outside any book, which is a book of its own */
export interface Book {
  readonly id: string;
  readonly kind: 'book' | 'bookpart' | 'score';
  readonly title: string;
  readonly headers: Headers;
  readonly paper: Paper;
  /* its scores, each one staff group at the top */
  readonly scores: ScoreMusic[];
  readonly from: From;
}

/* one \score: its headers, its staves, and the bars its timing makes */
export interface ScoreMusic {
  readonly headers: Headers;
  /* whether staves empty in a system are left out of it: in every system but the first, or in every one */
  readonly hideEmpty?: 'later' | 'all';
  readonly music: StaffGroup;
  /* where each bar starts, the first at 0 (an upbeat's bar shorter), and the time signature it is in */
  readonly bars: ReadonlyArray<{
    readonly at: Rational;
    readonly time: string;
    readonly number: number;
  }>;
  readonly length: Rational;
  /* the repeats written once and played more often (\repeat volta and segno), the outermost ones, in their order */
  readonly repeats?: readonly Repeat[];
  readonly from: From;
}
/* a repeat as it is played: the music from at to end count times, the alternative endings after it in turn */
export interface Repeat {
  readonly at: Rational;
  readonly end: Rational;
  readonly count: number;
  readonly alternatives: ReadonlyArray<{
    readonly at: Rational;
    readonly end: Rational;
  }>;
}

/* a construct the designer keeps in the file but does not draw (FR-017) */
export interface Gap {
  readonly construct: string;
  readonly from: From;
}

/* what is wrong in the files of a score (contracts/language.md, Problems) */
export interface Problem {
  readonly message: string;
  readonly severity: 'error' | 'warning';
  readonly from: From;
}

export interface Variable {
  readonly name: string;
  readonly from: From;
  readonly uses: From[];
}

export interface Score {
  /* the paths of the opened file ('') and every file it includes, in the order they are included */
  readonly files: string[];
  version?: string | undefined;
  language: string;
  readonly headers: Headers;
  readonly paper: Paper;
  readonly books: Book[];
  readonly variables: Map<string, Variable>;
  readonly gaps: Gap[];
  readonly problems: Problem[];
}

/* What LilyPond's own files define, kept once they were read, and where a duration that is not written comes from. */
import type { Node, Value } from './read';
import type { Duration, From, Gap, Note, Problem } from '../model/types';
import type { Rational } from '../model/rational';

/* the files LilyPond brings, which a score includes by name and the reader knows without reading them */
export const SYSTEM_FILES: ReadonlySet<string> = new Set(
  (
    'arabic articulate bagpipe base-tkit catalan deutsch english espanol event-listener festival gregorian hel-arabic ' +
    'italiano makam nederlands norsk persian portugues predefined-guitar-fretboards predefined-guitar-ninth-fretboards ' +
    'predefined-mandolin-fretboards predefined-ukulele-fretboards suomi svenska turkish-makam vlaams ' +
    'lilypond-book-preamble graphviz-init scale-definitions-init string-tunings-init toc-init satb ssaattbb piano-tkit ' +
    'vocal-tkit staff-tkit lyrics-tkit titling-init paper-defaults-init gregorian-init'
  )
    .split(' ')
    .map(name => `${name}.ly`),
);
export const LANGUAGE_FILES: ReadonlySet<string> = new Set([
  'catalan',
  'deutsch',
  'english',
  'espanol',
  'italiano',
  'nederlands',
  'norsk',
  'portugues',
  'suomi',
  'svenska',
  'vlaams',
]);

/* what reading a value at the top noted, and what it made: see Reader.rememberedValue */
export interface Journal {
  readonly reads: Map<string, Value | undefined>;
  readonly uses: Array<[string, From]>;
  readonly chord: Note[] | undefined;
  usesChord: boolean;
  impure: boolean;
}
export interface Remembered {
  readonly file: string;
  readonly language: string;
  readonly taken: readonly Node[];
  readonly reads: ReadonlyMap<string, Value | undefined>;
  readonly durationBefore: Duration;
  readonly graceBefore: Rational;
  readonly usesChord: boolean;
  readonly chordBefore: Note[] | undefined;
  readonly value: Value | undefined;
  readonly problems: readonly Problem[];
  readonly gaps: readonly Gap[];
  readonly uses: ReadonlyArray<[string, From]>;
  readonly durationAfter: Duration;
  readonly chordAfter: { readonly changed: boolean; readonly chord: Note[] | undefined };
  readonly graceAfter: Rational;
}
/* by the first node of the value, which is the same node for as long as its file's text is the same */
const REMEMBERED = new WeakMap<object, Remembered>();
/* what is remembered of a document from its first tree */
export const rememberedOf = (key: object): Remembered | undefined => REMEMBERED.get(key);
/* keeps what is remembered of a document */
export const remembers = (key: object, value: Remembered): void => void REMEMBERED.set(key, value);
export const sameDuration = (a: Duration, b: Duration): boolean =>
  a.log === b.log && a.dots === b.dots && a.factor.n === b.factor.n && a.factor.d === b.factor.d;

/* What Sign by Sign keeps of one writing system: its signs, the words they make, the rules they are read by, and the
   texts that are read or written with them. A picture that is read has a box around each sign, in the order they are
   read, as [x, y, width, height] in the pixels of the picture; a new sentence has the words it is made of. */
/** What a sign does: it says a sound, or a whole word, or it is not said, or it ends a word, or it goes around a name. */
export type SignKind = 'sound' | 'word' | 'silent' | 'divider' | 'frame';
/** What a rule does with the signs or the words (model/kinds.ts says each in a sentence). */
export type RuleKind = 'order' | 'echo' | 'silent' | 'divider' | 'loan' | 'fill' | 'swap';
export type Runs = 'left' | 'right';

export interface Sign {
  id: string;
  /** How the books call it, as G17 of Gardiner's list, or DA 08 of Linear B. */
  code: string;
  name: string;
  kind: SignKind;
  says?: string;
  /** The sound it stands for in a foreign name, where that is another one. */
  also?: string;
  /** Its outline, as the path of an SVG drawing, and how wide and high that is. */
  shape?: string;
  size?: [wide: number, high: number];
  note?: string;
}
export interface Rule {
  id: string;
  name: string;
  is: RuleKind;
  off?: boolean;
  about?: string;
  source?: string;
  /** Of an order: the kinds of words as they are written, which of them is read first, and what they mean together. */
  classes?: string[];
  reads?: number[];
  means?: string;
  /** Of a swap: the sound the writing has no sign for, and the one that stands in for it. */
  from?: string;
  to?: string;
}
export interface Word {
  id: string;
  signs: string[];
  says: string;
  means: string;
  class: string;
  source?: string;
}
export type Box = [x: number, y: number, wide: number, high: number];
/** A sign in a picture: where it is, which one somebody says it is, and how it looks there (model/look.ts). */
export interface Mark {
  id: string;
  at: Box;
  sign?: string;
  /** Whether a person said so; what the tool only thinks is not marked. */
  sure?: boolean;
  look?: string;
}
/** A part of a new sentence: a word of the list, a name that is spelled by its sounds, or one more sign. */
export interface Piece {
  id: string;
  word?: string;
  name?: string;
  sign?: string;
}
export interface Text {
  id: string;
  name: string;
  /** The picture beside the file, and how large it is. */
  picture?: string;
  size?: [wide: number, high: number];
  /** Where a line begins to run to, and whether the signs go across or down. */
  runs?: Runs;
  down?: boolean;
  marks?: Mark[];
  pieces?: Piece[];
  /** What it says according to somebody who can know, to hold the reading against. */
  known?: string;
  credit?: string;
}
export interface ToolDocument {
  script: string;
  about?: string;
  source?: string;
  runs: Runs;
  signs: Sign[];
  words: Word[];
  rules: Rule[];
  texts: Text[];
}
export const emptyDocument = (): ToolDocument => ({
  script: 'A writing system',
  runs: 'right',
  signs: [],
  words: [],
  rules: [],
  texts: [],
});
export const isToolDocument = (value: unknown): value is ToolDocument =>
  typeof value === 'object' && value !== null && Array.isArray((value as ToolDocument).signs);

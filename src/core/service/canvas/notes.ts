/* What a note on a level's canvas can be, the same for every backend: its place and size, its color and its text, and
   what a change to one is called. */
import { create } from '@bufbuild/protobuf';
import { Refused } from '../../storage/backend';
import { NoteBoxSchema, type NoteBox } from '../../storage/gen/adp/storage/v1/levels_pb';
import { options } from '../catalogue/kinds';
import { nonZero, present } from '../../platform/present';

/* how small and how large a note can be, and how long its text */
const SMALLEST = { width: 120, height: 72 };
const LARGEST = { width: 1200, height: 1200 };
const LONGEST = 20000;
const within = (value: number, least: number, most: number): number =>
  Math.min(most, Math.max(least, Number.isFinite(value) ? value : least));
/* a box as a note has one: where it is, and how large */
type Box = Pick<NoteBox, 'x' | 'y' | 'width' | 'height'>;
/* a note's place and size as they are kept: whole numbers, and a size a note can have */
export const boxOf = (box: Box | undefined, otherwise?: Box): NoteBox =>
  create(NoteBoxSchema, {
    x: Math.round(box?.x ?? otherwise?.x ?? 0),
    y: Math.round(box?.y ?? otherwise?.y ?? 0),
    width: Math.round(within(nonZero(box?.width) ?? nonZero(otherwise?.width) ?? 220, SMALLEST.width, LARGEST.width)),
    height: Math.round(
      within(nonZero(box?.height) ?? nonZero(otherwise?.height) ?? 150, SMALLEST.height, LARGEST.height),
    ),
  });
const colours = (): string[] => present(options()['note-colors'], "options()['note-colors']");
/* the color a note has when nobody says one: the first of the note colors (catalogue/kinds.ts) */
export const FIRST_COLOR = 'yellow';
/* The color of a note, refusing one that notes do not have. */
export function colorOf(colour: string): string {
  if (!colours().includes(colour)) {
    throw new Refused('invalid', `A note cannot be ${colour || 'without a color'}.`);
  }
  return colour;
}
/* The text of a note, with its line breaks made plain, refusing one longer than a note holds. */
export function textOf(text: string): string {
  if (text.length > LONGEST) {
    throw new Refused('invalid', 'That is more than a note holds.');
  }
  return text.replace(/\r\n?/g, '\n');
}
/* What a change to a note is called, by what of it is another: Edit, Recolor, Resize or Move, and nothing where
   nothing is. Only what is given changes. */
export function changeOf(
  note: { box?: Box; colour: string; text: string },
  box: Box | undefined,
  colour: string | undefined,
  text: string | undefined,
): '' | 'Edit' | 'Recolor' | 'Resize' | 'Move' {
  const moved =
    !!box &&
    !!note.box &&
    (box.x !== note.box.x || box.y !== note.box.y || box.width !== note.box.width || box.height !== note.box.height);
  return text !== undefined && text !== note.text
    ? 'Edit'
    : colour !== undefined && colour !== note.colour
      ? 'Recolor'
      : moved
        ? box.width !== present(note.box, 'note.box').width || box.height !== present(note.box, 'note.box').height
          ? 'Resize'
          : 'Move'
        : '';
}

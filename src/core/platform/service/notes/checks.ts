/* What is wrong with the notes of a diagram (src/core/platform/notes/notes.ts), in the words of the Problems: a color a
   note cannot have, a size it cannot be, and an id that two of them carry. */
import { type Check, listOf, number, objectOf, oneOf, said, text, textLike, twice, wholeFrom } from '../checking';
import { NOTE_COLORS, NOTE_SIZE } from '../../notes/notes';

const note: Check = objectOf(
  {
    id: text,
    text,
    colour: oneOf(...NOTE_COLORS),
    x: number,
    y: number,
    width: wholeFrom(NOTE_SIZE.least.width, NOTE_SIZE.most),
    height: wholeFrom(NOTE_SIZE.least.height, NOTE_SIZE.most),
    author: text,
    addedAt: textLike(
      'a time, as 2027-03-01, 2027-03 or 2027-03-01T14:30:00',
      /^-?\d{4,}-\d{2}(-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?Z?)?)?$/,
    ),
  },
  ['id', 'text', 'colour', 'x', 'y', 'width', 'height'],
);

/** What is wrong with the notes a document holds, which it may leave out. */
export function notesFound(notes: unknown): string[] {
  if (notes === undefined || notes === null) {
    return [];
  }
  const found: string[] = [];
  listOf(note)(notes, 'notes', found);
  twice(notes, 'notes', 'id', found);
  return said(found);
}

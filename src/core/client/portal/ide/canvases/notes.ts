/* The notes on the canvas that shows: which one is selected, which one is typed in, and what selecting, typing, moving,
   resizing, colouring and deleting do. A note is kept with its level, so every change here is a command of the levels
   store, which can be taken back. A note of an item is a Markdown document of the level shown as a note in the place
   of its card: its colour, place and size are kept with the level as a note's are, and its text is the document's
   file, which typing in it changes as the document's own tool does. */
import { whenOf } from '../../../../storage/text';
import { pageStorage } from '../storage';

/* when a note was added, in a few words */
export { whenOf };

/* the colours a note can have, by name; the first is the one a new note gets */
export const noteColours = (): readonly string[] => pageStorage().catalogue.options('note-colours');

/* A note on a level: its box, and where there is room for one. */
import type { Item, Note, NoteBox, Point, View } from '../../types';
import { Clicks } from '../../../drag';
import { linkOf } from '../../model';
import type { Line } from '../../../tool/kit/writing/markdown';
import type { StickyActions } from '../../../tool/kit/writing/note';

/* The canvas the notes are on, as its module hands it over: its level, how far its plane is moved and zoomed, the
   element of the plane's surroundings, where its cards are and how large, and how it is drawn again. */
export interface Stage {
  readonly level: Item;
  view: () => View;
  surface: () => HTMLElement | null;
  cards: () => NoteBox[];
  paint: () => void;
}

/* how small and how large a note can be, and how large a new one is; the storage holds a note to the same */
export const SMALLEST = { width: 120, height: 72 };

export const LARGEST = 1200;

export const FRESH = { width: 220, height: 150 };

/* the clicks on the notes, to tell a double click */
export const clicks = new Clicks();

/* The note that shows an item of a level in the place of its card: the first one, where a merge left two. */
export const noteFor = (level: Item, item: Item): Note | undefined => level.notes?.find(note => note.of === item.id);

/* the linked repository that makes the notes of a level read-only: one the level is, or is in */
export const lockOf = (level: Item): Item | null => linkOf(level);

/* where the notes are and how large, for a canvas that fits everything it holds */
export const noteBoxes = (level: Item): NoteBox[] =>
  (level.notes ?? []).map(note => ({ x: note.x, y: note.y, width: note.width, height: note.height }));

/* A place for a new note on what shows of the canvas: the free place nearest to its middle, where the note touches no
   card and no other note. Without one, its middle, a step further for each note that is there already. */
export function freePlace(on: Stage, surface: HTMLElement): Point {
  const rect = surface.getBoundingClientRect();
  const view = on.view();
  const gap = 14;
  const edge = 16 / view.k;
  const grid = 30;
  const left = -view.x / view.k + edge;
  const top = -view.y / view.k + edge;
  const right = (rect.width - view.x) / view.k - edge - FRESH.width;
  const bottom = (rect.height - view.y) / view.k - edge - FRESH.height;
  const middleX = (left + right) / 2;
  const middleY = (top + bottom) / 2;
  const taken = [...on.cards(), ...noteBoxes(on.level)];
  const free = (x: number, y: number): boolean =>
    !taken.some(
      other =>
        x < other.x + other.width + gap &&
        other.x < x + FRESH.width + gap &&
        y < other.y + other.height + gap &&
        other.y < y + FRESH.height + gap,
    );
  let best: Point | null = null;
  let near = Infinity;
  for (let x = left; x <= right; x += grid) {
    for (let y = top; y <= bottom; y += grid) {
      const far = Math.hypot(x - middleX, y - middleY);
      if (far < near && free(x, y)) {
        best = { x, y };
        near = far;
      }
    }
  }
  const step = ((on.level.notes?.length ?? 0) % 6) * 24;
  return best ?? { x: middleX + step, y: middleY + step };
}

/* how large an item shown as a note is at first */
export const SHOWN = { width: 320, height: 240 };

/* A note as the canvas shows it now: box is where it is and how large, which differs from the note's own while it is
   moved; draft is its text as far as it was typed, while it is edited; lines are its text as read; when says when it
   was added, in a few words and in full; locked is a note that cannot be changed. text is what it says: its own text,
   or the text of the file of the item it shows (item), which is coming while that is on its way; place is where that
   item is among the items of the level, and fileLocked says that its file is not written. */
export interface NoteView {
  note: Note;
  box: NoteBox;
  selected: boolean;
  editing: boolean;
  draft: string;
  text: string;
  coming: boolean;
  lines: readonly Line[];
  when: string;
  whenInFull: string;
  locked: boolean;
  item?: Item;
  place?: number;
  fileLocked?: boolean;
}

/* what a note asks for, each with the id of the note */
export type NoteActions = StickyActions;

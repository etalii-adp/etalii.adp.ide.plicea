/* What a note on a canvas looks like: the note every tool with notes draws (tool/shared/note.tsx), with, for a note of
   an item, the item's name over its text and a button that shows the item as its card again in the place of Delete. */
import type { VNode } from 'preact';
import { ico } from '../symbols';
import type { Line } from '../tool/shared/markdown';
import { StickyNote, type Format, type StickyActions } from '../tool/shared/note.tsx';
import { iconColour, KINDS } from './kinds';
import type { Item, Note, NoteBox } from './types';

export type { Format };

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

/* colours are the colours a note can have, by name */
export const NoteCard = ({
  view,
  colours,
  on,
}: {
  view: NoteView;
  colours: readonly string[];
  on: NoteActions;
}): VNode => {
  const { note, item } = view;
  return (
    <StickyNote
      view={{
        ...view,
        id: note.id,
        colour: note.colour,
        author: note.author,
        addedAt: note.addedAt,
        ...(item
          ? {
              head: {
                shows: ico(item.icon || KINDS[item.kind].icon, 'c-' + iconColour(item)),
                title: `${item.name}: its text is its own file`,
                name: item.name,
              },
              /* a note of an item is not deleted: the item shows as its card again */
              removal: { do: 'card', title: 'Show as Card', icon: ico(KINDS[item.kind].icon) },
              /* a note of an item is where arrows to that item end: it is found by its place, as the item's card is */
              data: { i: view.place, of: item.id },
            }
          : {}),
      }}
      colours={colours}
      on={on}
    />
  );
};

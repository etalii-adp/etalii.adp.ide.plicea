/* The notes of a mind map, as a canvas has them (the notes of the tool kit, shared/sticky.ts). A note that is selected is
   marked as an element of the map is, by n: and its id, so that the Properties show it. */
import type { MindMapDocument } from '../document';
import { changeNote, noteOf, noteSized, removeNote } from '../format/operations';
import {
  useStickyNotes,
  type DeepReadonly,
  type MenuEntry,
  type Shown,
  type StickyNotesOf,
} from '../../../../../core/client/portal/tool/kit';

/* how an element of the map that is a note is named: n: and the note's id */
export const NOTE_MARK = 'n:';

export const noteMark = (id: string): string => NOTE_MARK + id;

export const noteMarked = (picked: string): string | null =>
  picked.startsWith(NOTE_MARK) ? picked.slice(NOTE_MARK.length) : null;

/* The notes of the map that shows: what they do, and what a key does to the one that is selected. */
export const useNotes = ({
  doc,
  picked,
  pick,
  ...of
}: {
  doc: DeepReadonly<MindMapDocument>;
  picked: string;
  pick: (element: string) => void;
  change: Shown<MindMapDocument>['change'];
  locked: boolean;
  plane: { current: HTMLElement | null };
  menu: (entries: MenuEntry[], x: number, y: number) => void;
}): StickyNotesOf =>
  useStickyNotes<MindMapDocument>({
    ...of,
    selected: noteMarked(picked),
    pick: id => {
      pick(id === null ? '' : noteMark(id));
    },
    mark: noteMark,
    noteOf: id => noteOf(doc, id),
    changeNote,
    removeNote,
    sized: noteSized,
    no: 'The mind map cannot be changed.',
  });

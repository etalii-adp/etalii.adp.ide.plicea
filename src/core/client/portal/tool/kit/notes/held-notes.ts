/* What the parts of a page that shows a diagram with notes know of them (src/core/platform/notes/notes.ts): the notes of
   the document that shows, which of them are selected beside the elements of the diagram, and what moves and changes
   them. The document area hands it to all it draws (noted-editor.ts), so that a tool says that it has notes and nothing
   more: the selection of the canvas (select.ts), its menu, and the layer the notes are drawn on (notes.tsx) find it
   here. */
import { type RefObject, createContext } from 'preact';
import { useContext } from 'preact/hooks';
import type { Change } from '../../../../contract/contract';
import type { DeepReadonly, Point } from '../../../../contract/types';
import type { MenuEntry } from '../../../../contract/popups';
import type { KeptNote } from '../../../../../platform/notes/notes';
import type { Mover } from '../controls/select/held-select';

/** The notes of a document of some form: what they are, and giving it others. */
export interface NotesKept {
  readonly of: (doc: unknown) => ReadonlyArray<DeepReadonly<KeptNote>>;
  readonly set: (doc: unknown, notes: readonly KeptNote[]) => void;
}

/** The notes of the document that shows. */
export interface HeldNotes {
  readonly kept: NotesKept;
  readonly notes: ReadonlyArray<DeepReadonly<KeptNote>>;
  /* the elements that are selected and notes, by what the canvas calls them, and whether nothing else is */
  readonly picked: readonly string[];
  readonly alone: boolean;
  readonly pick: (element: string) => void;
  readonly change: Change<unknown>;
  readonly locked: boolean;
  readonly menu: (entries: MenuEntry[], x: number, y: number) => void;
  /* how a note moves with a drag; nothing for what is no note */
  readonly mover: (element: string) => Mover<unknown> | undefined;
  /* a press on a note, as the canvas moves everything that is selected, where it does (selectingOf) */
  readonly press: RefObject<((element: string) => (event: PointerEvent) => void) | null>;
  /* the document as it is drawn while something is dragged (useLive), where it is */
  readonly draft: RefObject<unknown>;
  /* where the menu of the canvas was opened last, on the page */
  readonly asked: RefObject<Point | null>;
  /* the layer says how the notes are counted on the plane, and how high the plane is */
  readonly laid: (on: NotesPlane) => void;
  /* the same, as it was said last */
  readonly plane: () => NotesPlane;
  /* adds a note at a point of the page, or under everything */
  readonly add: (at?: Point) => Promise<void>;
  /* the entries of the menu of the canvas: Add Note, where it was opened */
  readonly entries: () => MenuEntry[];
}
/** Where the notes of a document are counted from on its plane, how far one x is across it and one y down it (1
    nearly everywhere; not where a tool draws the same places closer together or further apart), whether an x is no
    place but a time, as on a timeline, and how high the plane is. */
export interface NotesPlane {
  readonly origin: Point;
  readonly wide: number;
  readonly tall: number;
  readonly timed: boolean;
  readonly high: number;
}
/** A plane that was not drawn yet. */
export const NOWHERE: NotesPlane = { origin: { x: 0, y: 0 }, wide: 1, tall: 1, timed: false, high: 0 };
/** Where a place of a note is on the plane. */
export const toPlane = ({ origin, wide, tall }: NotesPlane, at: Point): Point => ({
  x: origin.x + at.x * wide,
  y: origin.y + at.y * tall,
});
/** What place of a note a point of the plane is. */
export const fromPlane = ({ origin, wide, tall }: NotesPlane, at: Point): Point => ({
  x: (at.x - origin.x) / wide,
  y: (at.y - origin.y) / tall,
});

export const NotesHere = createContext<HeldNotes | null>(null);
/** The notes of the document that shows; nothing where its tool has none. */
export const useNotesHere = (): HeldNotes | null => useContext(NotesHere);

/** Where the note of an id is on the plane, for what the others who share the document marked. */
export function useNoteBox(): (id: string) => (Point & { width: number; height: number }) | undefined {
  const held = useNotesHere();
  return id => {
    const note = held?.notes.find(one => one.id === id);
    return note && { ...toPlane(held?.plane() ?? NOWHERE, note), width: note.width, height: note.height };
  };
}

/* Makes what the parts of a page know of the notes of the document that shows (held-notes.ts), of a document the
   document area holds (noted-editor.ts) and of one a page keeps itself. */
import { useRef } from 'preact/hooks';
import type { ToolHost } from '../../../../contract/host-shell';
import type { DeepReadonly, Item, Point } from '../../../../contract/types';
import {
  type KeptNote,
  NOTES_MEMBER,
  freePlace,
  noteMark,
  noteMarked,
  withNoteAdded,
  withNoteChanged,
} from '../../../../../platform/notes/notes';
import { type HeldNotes, type NotesKept, type NotesPlane, fromPlane, toPlane } from './held-notes';
import { onPlane } from '../../parts';

/* how far under the plane a note goes that is added without a place */
const UNDER = 24;

/** The notes a document keeps as its member notes. */
export const MEMBER_KEPT: NotesKept = {
  of: doc => (doc ? NOTES_MEMBER.of(doc) : []),
  set: (doc, next) => void NOTES_MEMBER.with(doc as object, next),
};

/** Whether what a canvas calls an element is a note. */
export const isNote = (element: string): boolean => noteMarked(element) !== undefined;
/** The note of a document that a canvas calls something by. */
export function noteAt(kept: NotesKept, doc: unknown, element: string): DeepReadonly<KeptNote> | undefined {
  const id = noteMarked(element);
  return id === undefined ? undefined : kept.of(doc).find(note => note.id === id);
}

/** What point of the plane on a surface a point of the page is; nothing where either is not there. */
export function placeOn(surface: string, point: Point | null | undefined): Point | undefined {
  const drawn =
    point &&
    document.querySelector(`:is(.surf[data-of="${CSS.escape(surface)}"], [data-notes="${CSS.escape(surface)}"]) .dg`);
  return drawn ? onPlane(drawn, point) : undefined;
}

/** Adds a note at a point of the plane, or under everything where none is given, and answers what the canvas calls it. */
export function addNote(
  kept: NotesKept,
  doc: unknown,
  { plane, at, author }: { plane: NotesPlane; at: Point | undefined; author: string },
): string {
  const held = kept.of(doc);
  const free = (): Point =>
    freePlace(
      held.map(note => ({ ...note, ...toPlane(plane, note) })),
      { x: 0, y: plane.high + UNDER },
    );
  const made = withNoteAdded(held, fromPlane(plane, at ?? free()), { author });
  kept.set(doc, made.notes);
  return noteMark(made.id);
}

/* what the notes are held of: the document that shows and how it is changed, the elements that are selected and how one
   is, and what the plane was when it was drawn last */
interface Holding extends Pick<HeldNotes, 'kept' | 'pick' | 'change' | 'locked' | 'plane' | 'laid'> {
  readonly item: Item;
  readonly host: ToolHost;
  readonly doc: unknown;
  /* what the surface the plane is on is of (Surface, of), which is the item nearly everywhere */
  readonly surface?: string | undefined;
  readonly selected: readonly string[];
}

/** The notes of the document that shows, as the parts of its page know them. */
export function useHolding({ item, host, doc, selected, surface = item.id, ...given }: Holding): HeldNotes {
  const { kept, change, locked, plane } = given;
  const press: HeldNotes['press'] = useRef(null);
  const draft: HeldNotes['draft'] = useRef<unknown>(null);
  const asked: HeldNotes['asked'] = useRef(null);
  const add = async (point?: Point): Promise<void> => {
    let made = '';
    await change(
      now => {
        made = addNote(kept, now, { plane: plane(), at: placeOn(surface, point), author: host.shell.me() });
      },
      () => made,
    );
  };
  return {
    ...given,
    add,
    notes: kept.of(doc),
    picked: selected.filter(isNote),
    alone: selected.length > 0 && selected.every(isNote),
    menu: (entries, x, y) => {
      host.shell.menu(entries, x, y);
    },
    mover: element => {
      const id = noteMarked(element);
      return id === undefined
        ? undefined
        : {
            by: (now, dx, dy) => {
              const note = noteAt(kept, now, element);
              if (note) {
                const to = { x: note.x + dx / plane().wide, y: note.y + dy / plane().tall };
                kept.set(now, withNoteChanged(kept.of(now), id, to));
              }
            },
          };
    },
    press,
    draft,
    asked,
    entries: () => [
      {
        label: 'Add Note',
        icon: 'note',
        disabled: locked ? `${item.name} cannot be changed.` : null,
        action: () => void add(asked.current ?? undefined),
      },
    ],
  };
}

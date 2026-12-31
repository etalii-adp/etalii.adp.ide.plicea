/* The layer the notes of a diagram are drawn on: what each shows and what a press, a key and the menu do to it, which is
   what a note does everywhere (sticky.ts). It finds the notes of the document that shows by itself (held-notes.ts). */
import type { RefObject } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { type DrawnNote, type StickyNotesOf, useStickyNotes } from '../controls/sticky';
import { noteMark, noteMarked, noteSized, withNoteChanged, withoutNotes } from '../../../../../platform/notes/notes';
import { type HeldNotes, type NotesPlane, toPlane } from './held-notes';
import type { Point } from '../../../../contract/types';
import { ARROWS } from '../controls/select';
import { keyScope } from '../../../keys';

/** Where most planes start to count: their top left corner. */
export const START: Point = { x: 0, y: 0 };

/** How the layer is drawn: the notes where the plane has them, and what they do. */
export interface DrawnNotes {
  readonly at: RefObject<HTMLSpanElement | null>;
  readonly drawn: readonly DrawnNote[];
  readonly of: StickyNotesOf;
}

/** What the layer shows and what its events do, worked out before it is drawn. */
export function useNotesLayer(held: HeldNotes, counted: Omit<NotesPlane, 'high'>): DrawnNotes {
  const at = useRef<HTMLSpanElement>(null);
  /* the surface the plane is on, which has the focus while a note is worked on */
  const surface = useRef<HTMLElement | null>(null);
  const { kept, picked, alone, pick, change, locked, asked } = held;
  const press = held.press.current;
  const on = (high = 0): NotesPlane => ({ ...counted, high });
  /* while something is dragged the notes are where the document that is drawn has them */
  const notes = held.draft.current ? kept.of(held.draft.current) : held.notes;
  const one = alone && picked.length === 1 ? noteMarked(picked[0] ?? '') : undefined;
  const of = useStickyNotes<unknown>({
    selected: one ?? null,
    isSelected: id => picked.includes(noteMark(id)),
    pick: id => {
      pick(id === null ? '' : noteMark(id));
    },
    change,
    mark: noteMark,
    noteOf: id => notes.find(note => note.id === id),
    changeNote: (doc, id, what) => {
      kept.set(doc, withNoteChanged(kept.of(doc), id, what));
    },
    removeNote: (doc, id) => {
      kept.set(doc, withoutNotes(kept.of(doc), [id]));
    },
    sized: noteSized,
    locked,
    no: 'It cannot be changed.',
    plane: surface,
    menu: held.menu,
    /* a frame drawn on the canvas finds a note, and a drag of the canvas moves it, as they do any other element */
    shows: note => ({ data: { item: note.id, el: noteMark(note.id), move: noteMark(note.id) } }),
    /* the canvas moves a note along with whatever else is selected, where it moves things at all */
    ...(press
      ? {
          drags: (id: string, event: PointerEvent): void => {
            press(noteMark(id))(event);
          },
        }
      : {}),
  });
  /* the arrows move the notes that are selected, where nothing else is, as they do on every canvas */
  const nudge = (event: KeyboardEvent): boolean => {
    const step = !event.ctrlKey && !event.metaKey && !event.altKey && ARROWS[event.key];
    if (!step || !alone || locked) {
      return false;
    }
    event.preventDefault();
    const far = event.shiftKey ? 10 : 1;
    void change(doc => {
      for (const element of picked) {
        held.mover(element)?.by(doc, step[0] * far, step[1] * far);
      }
    }, picked.join(' '));
    return true;
  };
  useLayoutEffect(() => {
    const plane = at.current?.closest<HTMLElement>('.dg');
    const room = plane?.closest<HTMLElement>('.surf, [data-notes]') ?? null;
    surface.current = room;
    held.laid(on(plane?.offsetHeight));
    keyScope({ commands: of.commands, keys: event => of.key(event) || nudge(event) })(room);
  });
  /* where the menu of the canvas is opened is where its Add Note adds one */
  useLayoutEffect(() => {
    const room = surface.current;
    const asks = (event: MouseEvent): void => {
      asked.current = { x: event.clientX, y: event.clientY };
    };
    room?.addEventListener('contextmenu', asks, true);
    return () => {
      room?.removeEventListener('contextmenu', asks, true);
    };
  }, []);
  return {
    at,
    of,
    drawn: notes.map(note => ({
      note,
      ...toPlane(on(), note),
      width: note.width,
      height: note.height,
    })),
  };
}

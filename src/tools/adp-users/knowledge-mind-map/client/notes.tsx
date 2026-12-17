/* The notes of a mind map, as a canvas has them (the note of the tool kit): a click selects one, a double click or
   Enter types in it as Markdown, with the bar's buttons and keys to format it, a drag moves it, its corner resizes it,
   a colour of its bar colours it, and Delete takes it away. A note that is selected is marked as an element of the map
   is, by n: and its id, so that the Properties show it. Every change is a change of the document, one step of Undo. */
import type { VNode } from 'preact';
import { useRef, useState } from 'preact/hooks';
import type { MindMapDocument, MindNote } from '../document';
import { changeNote, NOTE_COLOURS, noteOf, noteSized, removeNote } from './operations';
import {
  inFull,
  keyOnNote,
  formatted,
  putTyped,
  readMarkdown,
  StickyNote,
  onPlane,
  still,
  take,
  tickMarkdown,
  typedIn,
  whenOf,
  type DeepReadonly,
  type MenuEntry,
  type Shown,
  type StickyActions,
} from '../../../../core/client/common/tool/kit';

/* how an element of the map that is a note is named: n: and the note's id */
export const NOTE_MARK = 'n:';
export const noteMark = (id: string): string => NOTE_MARK + id;
export const noteMarked = (picked: string): string | null =>
  picked.startsWith(NOTE_MARK) ? picked.slice(NOTE_MARK.length) : null;

/* a note as the plane draws it: where, and how large */
export interface DrawnNote {
  note: DeepReadonly<MindNote>;
  x: number;
  y: number;
  width: number;
  height: number;
}

/* The notes of the map that shows: what draws them, and what a key does to the one that is selected. */
export function useNotes({
  doc,
  picked,
  pick,
  change,
  locked,
  plane,
  menu,
}: {
  doc: DeepReadonly<MindMapDocument>;
  picked: string;
  pick: (element: string) => void;
  change: Shown<MindMapDocument>['change'];
  locked: boolean;
  plane: { current: HTMLElement | null };
  menu: (entries: MenuEntry[], x: number, y: number) => void;
}): { draw: (notes: readonly DrawnNote[]) => VNode[]; key: (event: KeyboardEvent) => boolean } {
  /* the note that is typed in, with its text as far as it was typed and the text it had */
  const [editing, edit] = useState<{ id: string; from: string } | null>(null);
  const draft = useRef('');
  /* the note that is being moved or resized, how far it was moved and how large it is while it is */
  const [shifted, shift] = useState<{ id: string; dx: number; dy: number; width: number; height: number } | null>(null);
  const selected = noteMarked(picked);

  const fieldOf = (id: string): HTMLTextAreaElement | null =>
    plane.current?.querySelector<HTMLTextAreaElement>(`.note[data-note="${id}"] textarea`) ?? null;
  /* hands over what was typed, where it differs from what the note has */
  const commit = (): void => {
    const was = editing;
    if (!was) return;
    edit(null);
    if (!locked && draft.current !== was.from) void change(d => changeNote(d, was.id, { text: draft.current }));
  };
  const startEditing = (id: string): void => {
    const note = noteOf(doc, id);
    if (!note || locked) return;
    if (editing?.id !== id) {
      commit();
      draft.current = note.text;
      edit({ id, from: note.text });
    }
    pick(noteMark(id));
    requestAnimationFrame(() => {
      const field = fieldOf(id);
      if (!field) return;
      field.focus();
      field.setSelectionRange(field.value.length, field.value.length);
    });
  };
  const remove = (id: string): void => {
    if (locked) return;
    if (editing?.id === id) edit(null);
    void change(d => removeNote(d, id), '');
  };
  const put = (id: string, field: HTMLTextAreaElement, to: ReturnType<typeof typedIn> | undefined): void => {
    if (!to || editing?.id !== id) return;
    putTyped(field, to);
    draft.current = to.text;
  };
  const on: StickyActions = {
    edit: startEditing,
    remove,
    colour: (id, colour) => {
      if (!locked && noteOf(doc, id)?.colour !== colour) void change(d => changeNote(d, id, { colour }));
    },
    tick: (id, box, checked) => {
      const note = noteOf(doc, id);
      if (note && !locked) void change(d => changeNote(d, id, { text: tickMarkdown(note.text, box, checked) }));
    },
    input: (id, text) => {
      if (editing?.id === id) draft.current = text;
    },
    key: (id, event, field) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        field.blur();
        plane.current?.focus();
        return;
      }
      /* the keys of the map are not for a note that is typed in */
      event.stopPropagation();
      const to = keyOnNote(event, typedIn(field));
      if (to) {
        event.preventDefault();
        put(id, field, to);
      }
    },
    format: (id, what, field) => put(id, field, formatted(what, typedIn(field))),
    done: id => {
      if (editing?.id === id) commit();
    },
  };

  /* A press on a note selects it, and a drag moves it; a press on its corner resizes it. The map holds the pointer
     meanwhile, and the note is drawn where it is dragged to until it is let go. */
  const press = (event: PointerEvent, id: string): void => {
    const target = event.target as Element;
    if (event.button || target.closest('.nbar,textarea,input')) return;
    /* a press on a note is not one beside everything, and does not move the plane */
    take(event);
    if (selected !== id) {
      commit();
      pick(noteMark(id));
    }
    const note = noteOf(doc, id);
    const on = plane.current;
    if (locked || !note || !on || editing?.id === id) return;
    const resizing = !!target.closest('[data-resize]');
    const from = onPlane(on, { x: event.clientX, y: event.clientY });
    const [x, y] = [event.clientX, event.clientY];
    let now: { id: string; dx: number; dy: number; width: number; height: number } | null = null;
    const move = (moved: PointerEvent): void => {
      if (!now && still(moved.clientX - x, moved.clientY - y)) return;
      const at = onPlane(on, { x: moved.clientX, y: moved.clientY });
      const [dx, dy] = [at.x - from.x, at.y - from.y];
      now = resizing
        ? { id, dx: 0, dy: 0, ...noteSized(note.width + dx, note.height + dy) }
        : { id, dx: Math.round(dx), dy: Math.round(dy), width: note.width, height: note.height };
      shift(now);
    };
    const end = (): void => {
      removeEventListener('pointermove', move, true);
      removeEventListener('pointerup', end, true);
      removeEventListener('pointercancel', end, true);
      const went = now;
      if (!went) return;
      /* the click that letting go gives is not one on the map */
      const swallow = (click: Event): void => click.stopPropagation();
      addEventListener('click', swallow, { capture: true, once: true });
      setTimeout(() => removeEventListener('click', swallow, true), 0);
      void change(
        d =>
          changeNote(
            d,
            id,
            resizing ? { width: went.width, height: went.height } : { x: note.x + went.dx, y: note.y + went.dy },
          ),
        noteMark(id),
      ).finally(() => shift(null));
    };
    addEventListener('pointermove', move, true);
    addEventListener('pointerup', end, true);
    addEventListener('pointercancel', end, true);
  };

  const draw = (notes: readonly DrawnNote[]): VNode[] => {
    const now = new Date();
    return notes.map(({ note, x, y, width, height }) => {
      const typing = editing?.id === note.id;
      const box =
        shifted?.id === note.id
          ? { x: x + shifted.dx, y: y + shifted.dy, width: shifted.width, height: shifted.height }
          : { x, y, width, height };
      const added = note.addedAt ? new Date(note.addedAt) : undefined;
      const known = added && !Number.isNaN(added.getTime()) ? added : undefined;
      return (
        <div
          key={note.id}
          class="km-note"
          onPointerDown={event => press(event, note.id)}
          onContextMenu={event => {
            if ((event.target as Element).closest('textarea')) return;
            event.preventDefault();
            event.stopPropagation();
            pick(noteMark(note.id));
            const no = locked ? 'The mind map cannot be changed.' : null;
            menu(
              [
                { label: 'Edit', shortcut: 'Enter', icon: 'edit', disabled: no, action: () => startEditing(note.id) },
                '-',
                { label: 'Delete', shortcut: 'Del', icon: 'trash', disabled: no, action: () => remove(note.id) },
              ],
              event.clientX,
              event.clientY,
            );
          }}
          onDblClick={event => {
            if (!(event.target as Element).closest('.nbar,textarea')) startEditing(note.id);
          }}
        >
          <StickyNote
            view={{
              id: note.id,
              colour: note.colour,
              author: note.author ?? '',
              ...(known ? { addedAt: known } : {}),
              box,
              selected: selected === note.id,
              editing: typing,
              draft: typing ? draft.current : '',
              text: note.text,
              lines: readMarkdown(note.text),
              when: known ? whenOf(known, now) : '',
              whenInFull: known ? inFull(known) : '',
              locked,
              data: { item: note.id },
            }}
            colours={NOTE_COLOURS}
            on={on}
          />
        </div>
      );
    });
  };

  /* Delete takes the selected note away, Enter and F2 type in it, and Escape selects nothing. */
  const key = (event: KeyboardEvent): boolean => {
    if (!selected || editing || !noteOf(doc, selected)) return false;
    if (event.key === 'Delete' || event.key === 'Backspace') remove(selected);
    else if (event.key === 'Enter' || event.key === 'F2') startEditing(selected);
    else if (event.key === 'Escape') pick('');
    else return false;
    event.preventDefault();
    event.stopPropagation();
    return true;
  };
  return { draw, key };
}

/* The notes of a document that a tool draws on a canvas of its own, each typed in as Markdown as a note on a canvas is
   (note.tsx): a click selects one, a double click or Enter types in it, with the bar's buttons and keys to format it, a
   drag moves it, its corner resizes it, a colour of its bar colours it, and Delete takes it away. Every change is a
   change of the document, one step of Undo. How the document holds its notes is the tool's: it says how one is found,
   changed and removed. A note may show the text of something else, as a document of the project (shows); what is typed
   in it is then written there (write). */
import { useRef, useState } from 'preact/hooks';
import type { DeepReadonly } from '../../../../contract/types';
import { onPlane, type Shown } from '../../parts';
import { still, take } from '../../../drag';
import { KEYS } from '../../../keys/default-keys';
import type { MenuEntry } from '../../../../contract/popups';
import { inFull, whenOf } from '../../../../../storage/text';
import { read, tick as ticked } from '../writing/markdown';
import { formatted, keyOnNote, putTyped, typedIn, type StickyActions, type StickyView } from '../writing/note';

/* a note as a document holds it */
export interface KeptNote {
  id: string;
  text: string;
  colour: string;
  author?: string;
  addedAt?: string;
  x: number;
  y: number;
  width: number;
  height: number;
}
/* what of a note is changed */
export type NoteChange = Partial<Pick<KeptNote, 'text' | 'colour' | 'x' | 'y' | 'width' | 'height'>>;

/* a note as the plane draws it: where, and how large */
export interface DrawnNote {
  note: DeepReadonly<KeptNote>;
  x: number;
  y: number;
  width: number;
  height: number;
}

/* what the notes that show do: a press, the menu, a double click, the actions of the note, and what a key does to the
   one that is selected; shownOf says what one shows */
export interface StickyNotesOf {
  key: (event: KeyboardEvent) => boolean;
  /* the menu of the note that is selected, whose keys are the canvas's while it is */
  commands: () => MenuEntry[];
  /* the entries of a note's menu, for a canvas that opens it itself */
  entries: (id: string) => MenuEntry[];
  press: (event: PointerEvent, id: string) => void;
  on: StickyActions;
  shownOf: (drawn: DrawnNote, now: Date) => StickyView;
  menuOf: (id: string, event: MouseEvent) => void;
  typeIn: (id: string, event: MouseEvent) => void;
}

/* what the tool says of its notes */
export interface HeldNotes<T> {
  /* the id of the note that is selected alone, and how one is selected; whether one is among what is selected */
  selected: string | null;
  isSelected?: (id: string) => boolean;
  pick: (id: string | null) => void;
  change: Shown<T>['change'];
  /* what is marked once a note was moved */
  mark: (id: string) => string;
  noteOf: (id: string) => DeepReadonly<KeptNote> | undefined;
  changeNote: (doc: T, id: string, what: NoteChange) => void;
  removeNote: (doc: T, id: string) => void;
  sized: (width: number, height: number) => { width: number; height: number };
  locked: boolean;
  /* why nothing can be changed, where it cannot */
  no: string;
  plane: { current: HTMLElement | null };
  menu: (entries: MenuEntry[], x: number, y: number) => void;
  /* what a note shows beside or in the place of its own: the text of what it shows, with its name and icon */
  shows?: (note: DeepReadonly<KeptNote>) => Partial<StickyView> | undefined;
  /* writes the text of such a note; false where the note holds its text itself */
  write?: (id: string, text: string) => boolean;
  /* a press on a note, where the canvas moves everything that is selected itself */
  drags?: (id: string, event: PointerEvent) => void;
}

/* The notes that show: what they do, and what a key does to the one that is selected. */
export function useStickyNotes<T>({
  selected,
  isSelected = id => id === selected,
  pick,
  change,
  mark,
  noteOf,
  changeNote,
  removeNote,
  sized,
  locked,
  no,
  plane,
  menu,
  shows,
  write,
  drags,
}: HeldNotes<T>): StickyNotesOf {
  /* the note that is typed in, with its text as far as it was typed and the text it had */
  const [editing, edit] = useState<{ id: string; from: string } | null>(null);
  const draft = useRef('');
  /* the note that is being moved or resized, how far it was moved and how large it is while it is */
  const [shifted, shift] = useState<{ id: string; dx: number; dy: number; width: number; height: number } | null>(null);
  /* the text of a note: its own, or that of what it shows */
  const textOf = (note: DeepReadonly<KeptNote>): string => shows?.(note)?.text ?? note.text;
  const fixed = (note: DeepReadonly<KeptNote>): boolean => {
    const shown = shows?.(note);
    return locked || !!shown?.fileLocked || !!shown?.coming;
  };
  /* gives a note its text: in the document, or where what it shows is kept */
  const say = (id: string, text: string): void => {
    if (!write?.(id, text)) {
      void change(d => {
        changeNote(d, id, { text });
      });
    }
  };

  const fieldOf = (id: string): HTMLTextAreaElement | null =>
    plane.current?.querySelector<HTMLTextAreaElement>(`.note[data-note="${id}"] textarea`) ?? null;
  /* hands over what was typed, where it differs from what the note has */
  const commit = (): void => {
    const was = editing;
    if (!was) {
      return;
    }
    edit(null);
    if (!locked && draft.current !== was.from) {
      say(was.id, draft.current);
    }
  };
  const startEditing = (id: string): void => {
    const note = noteOf(id);
    if (!note || fixed(note)) {
      return;
    }
    if (editing?.id !== id) {
      commit();
      draft.current = textOf(note);
      edit({ id, from: draft.current });
    }
    pick(id);
    requestAnimationFrame(() => {
      const field = fieldOf(id);
      if (!field) {
        return;
      }
      field.focus();
      field.setSelectionRange(field.value.length, field.value.length);
    });
  };
  const remove = (id: string): void => {
    if (locked) {
      return;
    }
    if (editing?.id === id) {
      edit(null);
    }
    void change(d => {
      removeNote(d, id);
    }, '');
  };
  const put = (id: string, field: HTMLTextAreaElement, to: ReturnType<typeof typedIn> | undefined): void => {
    if (!to || editing?.id !== id) {
      return;
    }
    putTyped(field, to);
    draft.current = to.text;
  };
  const on: StickyActions = {
    edit: startEditing,
    remove,
    colour: (id, colour) => {
      if (!locked && noteOf(id)?.colour !== colour) {
        void change(d => {
          changeNote(d, id, { colour });
        });
      }
    },
    tick: (id, box, checked) => {
      const note = noteOf(id);
      if (note && !fixed(note)) {
        say(id, ticked(textOf(note), box, checked));
      }
    },
    input: (id, text) => {
      if (editing?.id === id) {
        draft.current = text;
      }
    },
    key: (id, event, field) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        field.blur();
        plane.current?.focus();
        return;
      }
      /* the keys of the canvas are not for a note that is typed in */
      event.stopPropagation();
      const to = keyOnNote(event, typedIn(field));
      if (to) {
        event.preventDefault();
        put(id, field, to);
      }
    },
    format: (id, what, field) => {
      put(id, field, formatted(what, typedIn(field)));
    },
    done: id => {
      if (editing?.id === id) {
        commit();
      }
    },
  };

  /* A press on a note selects it, and a drag moves it; a press on its corner resizes it. The canvas holds the pointer
     meanwhile, and the note is drawn where it is dragged to until it is let go. */
  const press = (event: PointerEvent, id: string): void => {
    const target = event.target as Element;
    if (event.button || target.closest('.nbar,textarea,input')) {
      return;
    }
    const resizing = !!target.closest('[data-resize]');
    if (drags && !resizing) {
      if (editing?.id !== id) {
        commit();
        drags(id, event);
      }
      return;
    }
    /* a press on a note is not one beside everything, and does not move the plane */
    take(event);
    if (selected !== id) {
      commit();
      pick(id);
    }
    const note = noteOf(id);
    const on = plane.current;
    if (locked || !note || !on || editing?.id === id) {
      return;
    }
    const from = onPlane(on, { x: event.clientX, y: event.clientY });
    const [x, y] = [event.clientX, event.clientY];
    let now: { id: string; dx: number; dy: number; width: number; height: number } | null = null;
    const move = (moved: PointerEvent): void => {
      if (!now && still(moved.clientX - x, moved.clientY - y)) {
        return;
      }
      const at = onPlane(on, { x: moved.clientX, y: moved.clientY });
      const [dx, dy] = [at.x - from.x, at.y - from.y];
      now = resizing
        ? { id, dx: 0, dy: 0, ...sized(note.width + dx, note.height + dy) }
        : { id, dx: Math.round(dx), dy: Math.round(dy), width: note.width, height: note.height };
      shift(now);
    };
    const end = (): void => {
      removeEventListener('pointermove', move, true);
      removeEventListener('pointerup', end, true);
      removeEventListener('pointercancel', end, true);
      const went = now;
      if (!went) {
        return;
      }
      /* the click that letting go gives is not one on the canvas */
      const swallow = (click: Event): void => {
        click.stopPropagation();
      };
      addEventListener('click', swallow, { capture: true, once: true });
      setTimeout(() => {
        removeEventListener('click', swallow, true);
      }, 0);
      void change(d => {
        changeNote(
          d,
          id,
          resizing ? { width: went.width, height: went.height } : { x: note.x + went.dx, y: note.y + went.dy },
        );
      }, mark(id)).finally(() => {
        shift(null);
      });
    };
    addEventListener('pointermove', move, true);
    addEventListener('pointerup', end, true);
    addEventListener('pointercancel', end, true);
  };

  /* what the note shows where it is drawn: moved or resized while it is, typed in while it is */
  const shownOf = ({ note, x, y, width, height }: DrawnNote, now: Date): StickyView => {
    const own = shows?.(note);
    const text = own?.text ?? note.text;
    const typing = editing?.id === note.id;
    const box =
      shifted?.id === note.id
        ? { x: x + shifted.dx, y: y + shifted.dy, width: shifted.width, height: shifted.height }
        : { x, y, width, height };
    const added = note.addedAt ? new Date(note.addedAt) : undefined;
    const known = added && !Number.isNaN(added.getTime()) ? added : undefined;
    return {
      id: note.id,
      colour: note.colour,
      author: note.author ?? '',
      ...(known ? { addedAt: known } : {}),
      box,
      selected: isSelected(note.id),
      editing: typing,
      draft: typing ? draft.current : '',
      text,
      lines: read(text),
      when: known ? whenOf(known, now) : '',
      whenInFull: known ? inFull(known) : '',
      locked,
      data: { item: note.id },
      ...own,
    };
  };
  /* the menu of a note: Edit and Delete */
  const entriesOf = (id: string): MenuEntry[] => {
    const why = locked ? no : null;
    const note = noteOf(id);
    return [
      {
        label: 'Edit',
        shortcut: KEYS.open,
        icon: 'edit',
        disabled: why ?? (note && fixed(note) ? 'Its file cannot be changed.' : null),
        action: () => {
          startEditing(id);
        },
      },
      '-',
      {
        label: 'Delete',
        shortcut: KEYS.remove,
        icon: 'trash',
        disabled: why,
        action: () => {
          remove(id);
        },
      },
    ];
  };
  const menuOf = (id: string, event: MouseEvent): void => {
    if ((event.target as Element).closest('textarea')) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    pick(id);
    menu(entriesOf(id), event.clientX, event.clientY);
  };
  /* a double click types in a note, but not on its bar */
  const typeIn = (id: string, event: MouseEvent): void => {
    if (!(event.target as Element).closest('.nbar,textarea')) {
      startEditing(id);
    }
  };

  /* the selected note's menu has its keys (keys.ts); F2 types in it too, and Escape selects nothing */
  const commands = (): MenuEntry[] =>
    selected && !editing && noteOf(selected)
      ? [
          ...entriesOf(selected),
          {
            label: 'Edit',
            shortcut: KEYS.rename,
            disabled: locked ? no : null,
            action: () => {
              startEditing(selected);
            },
          },
        ]
      : [];
  const key = (event: KeyboardEvent): boolean => {
    if (!selected || editing || !noteOf(selected) || event.key !== 'Escape') {
      return false;
    }
    pick(null);
    return true;
  };
  return { key, commands, entries: entriesOf, press, on, shownOf, menuOf, typeIn };
}

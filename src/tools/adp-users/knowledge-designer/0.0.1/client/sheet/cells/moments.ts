/* A field a day, a time or both is typed in. The browser says such a field changed at every digit that makes a whole
   day, so the year 2026 passes 0002, 0020 and 0202: what is typed is kept once, when the field is left or on Enter,
   and a day that is picked in the calendar at once. */
import { cellOf } from '../cells';

/* the fields that are typed in, with something that is not kept yet */
const typing = new WeakSet<EventTarget>();

/* the keys that change nothing in a field: those that leave it, and those that are held with another key */
const LEAVES: readonly string[] = ['Tab', 'Shift', 'Control', 'Alt', 'Meta'];

export interface MomentField {
  ref: (field: HTMLInputElement | null) => void;
  onKeyDown: (event: KeyboardEvent) => void;
  onPointerDown: (event: PointerEvent) => void;
  onChange: (event: Event) => void;
  onBlur: (event: FocusEvent) => void;
}

/** What such a field shows, and what keeps what was typed or picked: keep says whether it was taken, and a field that
    holds a part of a day, or one that is refused, shows what it held before. */
export function momentField(shows: string, keep: (typed: string) => boolean): MomentField {
  const settle = (field: HTMLInputElement): void => {
    typing.delete(field);
    if (field.validity.badInput || (field.value !== shows && !keep(field.value))) {
      field.value = shows;
    }
  };
  return {
    /* a table that is drawn again while the field is typed in, as when a change is saved, leaves what is typed */
    ref: field => {
      if (field && !typing.has(field) && field.value !== shows) {
        field.value = shows;
      }
    },
    onKeyDown: event => {
      const field = event.currentTarget as HTMLInputElement;
      if (event.key === 'Enter') {
        event.preventDefault();
        settle(field);
        cellOf(field)?.focus();
      } else if (event.key === 'Escape') {
        typing.delete(field);
        field.value = shows;
        const cell = cellOf(field);
        if (cell) {
          event.stopPropagation();
          cell.focus();
        }
      } else if (!LEAVES.includes(event.key)) {
        typing.add(field);
      }
    },
    onPointerDown: event => {
      typing.delete(event.currentTarget as HTMLInputElement);
    },
    onChange: event => {
      const field = event.currentTarget as HTMLInputElement;
      if (!typing.has(field)) {
        settle(field);
      }
    },
    onBlur: event => {
      const field = event.currentTarget as HTMLInputElement;
      if (typing.has(field)) {
        settle(field);
      }
    },
  };
}

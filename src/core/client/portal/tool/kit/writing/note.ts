/* What the template note.tsx works out without markup: its types, its constants and its helpers. The template
   holds only what is drawn. */
import type { Line } from './markdown';
import type { VNode } from 'preact';
import { type Typed, wrap, list, indent, enter } from './note-text';
import { present } from '../../../../../platform/present';

/* what a button of the bar does to the text that is being typed */
export type Format = 'bold' | 'italic' | 'underline' | 'bullet' | 'check' | 'in' | 'out';

/* where a note is and how large */
export interface StickyBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/* A note as it shows now: its id, colour, author and when it was added (addedAt, when, whenInFull); box is where it is
   and how large, which differs from the note's own while it is moved; draft is its text as far as it was typed, while
   it is edited; text is what it says and lines that text as read, coming while that is on its way; locked is a note
   that cannot be changed, and fileLocked one whose text cannot be typed in. A note that shows something else in the
   place it would have (head) says so over its text, and is taken away as removal says rather than deleted. */
export interface StickyView {
  id: string;
  colour: string;
  author: string;
  addedAt?: Date;
  box: StickyBox;
  selected: boolean;
  editing: boolean;
  draft: string;
  text: string;
  coming?: boolean;
  lines: readonly Line[];
  when: string;
  whenInFull: string;
  locked: boolean;
  fileLocked?: boolean;
  /* what is over its text, with what it says where the pointer rests on it, and what its text is called */
  head?: { shows: VNode; title: string; name: string };
  /* the button that takes it away, where that is not Delete */
  removal?: { do: string; title: string; icon: VNode };
  /* attributes the place it is drawn in finds it by, beside data-note */
  data?: Readonly<Record<string, string | number | undefined>>;
}

/* what a note asks for, each with the id of the note; a key and a button of the bar get the field the text is typed
   in */
export interface StickyActions {
  edit: (id: string) => void;
  remove: (id: string) => void;
  colour: (id: string, colour: string) => void;
  tick: (id: string, box: number, checked: boolean) => void;
  input: (id: string, text: string) => void;
  key: (id: string, event: KeyboardEvent, field: HTMLTextAreaElement) => void;
  format: (id: string, what: Format, field: HTMLTextAreaElement) => void;
  done: (id: string) => void;
}

/* a button of the bar leaves the focus where it is, so the text stays selected for what the button does */
export const keepFocus = (event: Event): void => {
  event.preventDefault();
};

/* the text typed in a field, with what is selected in it */
export const typedIn = (field: HTMLTextAreaElement): Typed => ({
  text: field.value,
  from: field.selectionStart,
  to: field.selectionEnd,
});

/* what a button of the bar, or its key, does to the text */
export function formatted(what: Format, typed: Typed): Typed {
  if (what === 'bold') {
    return wrap(typed, '**');
  }
  if (what === 'italic') {
    return wrap(typed, '*');
  }
  if (what === 'underline') {
    return wrap(typed, '<u>', '</u>');
  }
  if (what === 'bullet' || what === 'check') {
    return list(typed, what);
  }
  return indent(typed, what === 'in' ? 1 : -1);
}

const KEYS: Record<string, Format> = { b: 'bold', i: 'italic', u: 'underline' };

/* What a key does to the text of a note while it is typed: Tab and Shift+Tab indent, Enter goes on with a list, and
   Ctrl+B, Ctrl+I and Ctrl+U format. The text and its selection afterwards, or nothing for a key that is not one of
   them, which the field then takes as it does. Escape is for the place the note is in. */
export function keyOnNote(event: KeyboardEvent, typed: Typed): Typed | undefined {
  const main = (event.ctrlKey || event.metaKey) && !event.altKey;
  const key = event.key.toLowerCase();
  if (event.key === 'Tab') {
    return indent(typed, event.shiftKey ? -1 : 1);
  }
  if (event.key === 'Enter' && !event.shiftKey && !main) {
    return enter(typed) ?? undefined;
  }
  if (main && !event.shiftKey && KEYS[key]) {
    return formatted(KEYS[key], typed);
  }
  return undefined;
}

/* puts a text with its selection in the field */
export function putTyped(field: HTMLTextAreaElement, to: Typed): void {
  field.value = to.text;
  field.setSelectionRange(to.from, to.to);
  field.focus();
}

/* what StickyNote shows and what its events do, worked out before it is drawn */
export function useStickyNote({
  view,
  colours,
  on,
}: {
  view: StickyView;
  colours: readonly string[];
  on: StickyActions;
}): {
  field: (event: Event) => HTMLTextAreaElement | null;
  head: { shows: VNode; title: string; name: string } | undefined;
  view: StickyView;
  colours: readonly string[];
  on: StickyActions;
} {
  const field = (event: Event): HTMLTextAreaElement | null =>
    present(
      (event.currentTarget as HTMLElement).closest('.note'),
      "(event.currentTarget as HTMLElement).closest('.note')",
    ).querySelector('textarea');
  const head = view.head;
  return { field, head, view, colours, on };
}

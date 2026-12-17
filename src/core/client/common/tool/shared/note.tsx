/* What a note looks like, on a canvas and in every tool that has notes of its own (a mind map): its text as Markdown,
   who added it and when, and, while it is selected, a bar over it with the buttons that format its text, its colours
   and the one that deletes it, and a corner to resize it by. What the buttons and keys do to the text that is typed is
   here too, so that a note is typed in alike wherever it is. Nothing here knows where a note is kept. */
import type { VNode } from 'preact';
import { ico } from '../../symbols';
import type { Line } from './markdown';
import { Markdown } from './markdown.tsx';
import { enter, indent, list, wrap, type Typed } from './note-text';
import { capital } from '../../../../storage/text';

/* what a button of the bar does to the text that is being typed */
export type Format = 'bold' | 'italic' | 'underline' | 'bullet' | 'check' | 'in' | 'out';
/* the buttons of the bar while a note is typed in; their icons are made when they are drawn, once the page has its
   symbols */
const FORMATS: readonly (readonly [Format, title: string, shows: () => string | VNode])[] = [
  ['bold', 'Bold (Ctrl+B)', () => <b>B</b>],
  ['italic', 'Italic (Ctrl+I)', () => <i>I</i>],
  ['underline', 'Underline (Ctrl+U)', () => <u>U</u>],
  ['bullet', 'Bullets', () => ico('list')],
  ['check', 'Checkboxes', () => ico('checkbox')],
  ['out', 'Less indentation (Shift+Tab)', () => ico('outdent')],
  ['in', 'More indentation (Tab)', () => ico('indent')],
];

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
const keepFocus = (event: Event): void => event.preventDefault();

/* colours are the colours a note can have, by name */
export const StickyNote = ({
  view,
  colours,
  on,
}: {
  view: StickyView;
  colours: readonly string[];
  on: StickyActions;
}): VNode => {
  const field = (event: Event): HTMLTextAreaElement | null =>
    (event.currentTarget as HTMLElement).closest('.note')!.querySelector('textarea');
  const head = view.head;
  return (
    <div
      class={`note n-${view.colour}${view.selected ? ' on' : ''}${view.editing ? ' editing' : ''}${head ? ' of' : ''}`}
      data-note={view.id}
      {...Object.fromEntries(Object.entries(view.data ?? {}).map(([name, value]) => [`data-${name}`, value]))}
      style={`left:${view.box.x}px;top:${view.box.y}px;width:${view.box.width}px;height:${view.box.height}px`}
    >
      {view.selected && !view.locked ? (
        <div class="nbar" role="toolbar" aria-label="Note">
          {view.editing ? (
            FORMATS.map(([what, title, shows]) => (
              <button
                class="ib"
                data-format={what}
                title={title}
                aria-label={title}
                onPointerDown={keepFocus}
                onClick={event => {
                  const textarea = field(event);
                  if (textarea) on.format(view.id, what, textarea);
                }}
              >
                {shows()}
              </button>
            ))
          ) : (
            <button
              class="ib"
              data-do="edit"
              title="Edit (Enter)"
              aria-label="Edit"
              disabled={view.fileLocked || view.coming}
              onClick={() => on.edit(view.id)}
            >
              {ico('edit')}
            </button>
          )}
          <span class="nsep"></span>
          {colours.map(colour => (
            <button
              class={`nsw n-${colour}${colour === view.colour ? ' on' : ''}`}
              data-colour={colour}
              title={capital(colour)}
              aria-label={capital(colour)}
              aria-pressed={colour === view.colour}
              onPointerDown={keepFocus}
              onClick={() => on.colour(view.id, colour)}
            ></button>
          ))}
          <span class="nsep"></span>
          <button
            class="ib"
            data-do={view.removal?.do ?? 'delete'}
            title={view.removal?.title ?? 'Delete (Del)'}
            aria-label={view.removal?.title ?? 'Delete'}
            onPointerDown={keepFocus}
            onClick={() => on.remove(view.id)}
          >
            {view.removal?.icon ?? ico('x')}
          </button>
        </div>
      ) : (
        ''
      )}
      {head ? (
        <div class="nh" title={head.title}>
          {head.shows}
          <b>{head.name}</b>
        </div>
      ) : (
        ''
      )}
      {view.editing ? (
        <textarea
          class="nt"
          value={view.draft}
          spellcheck={false}
          aria-label={head ? `Text of ${head.name}, as Markdown` : 'Text of the note, as Markdown'}
          placeholder="Type a note. **bold**, *italic*, - bullets, - [ ] checkboxes"
          onInput={event => on.input(view.id, event.currentTarget.value)}
          onKeyDown={event => on.key(view.id, event, event.currentTarget)}
          onBlur={() => on.done(view.id)}
        ></textarea>
      ) : (
        <div class="nb">
          {view.coming ? (
            <span class="nempty">Reading {head?.name}</span>
          ) : view.text.trim() ? (
            <Markdown
              lines={view.lines}
              tick={view.locked || view.fileLocked ? undefined : (box, checked) => on.tick(view.id, box, checked)}
            />
          ) : (
            <span class="nempty">{head ? `${head.name} is empty` : 'Empty note'}</span>
          )}
        </div>
      )}
      <div class="nf">
        <span class="nwho" title={view.author ? `Added by ${view.author}` : undefined}>
          {view.author}
        </span>
        {view.addedAt ? (
          <time datetime={view.addedAt.toISOString()} title={view.whenInFull}>
            {view.when}
          </time>
        ) : (
          ''
        )}
      </div>
      {view.selected && !view.locked ? <span class="nrz" data-resize="" title="Drag to resize"></span> : ''}
    </div>
  );
};

/* the text typed in a field, with what is selected in it */
export const typedIn = (field: HTMLTextAreaElement): Typed => ({
  text: field.value,
  from: field.selectionStart,
  to: field.selectionEnd,
});
/* what a button of the bar, or its key, does to the text */
export function formatted(what: Format, typed: Typed): Typed {
  if (what === 'bold') return wrap(typed, '**');
  if (what === 'italic') return wrap(typed, '*');
  if (what === 'underline') return wrap(typed, '<u>', '</u>');
  if (what === 'bullet' || what === 'check') return list(typed, what);
  return indent(typed, what === 'in' ? 1 : -1);
}
const KEYS: Record<string, Format> = { b: 'bold', i: 'italic', u: 'underline' };
/* What a key does to the text of a note while it is typed: Tab and Shift+Tab indent, Enter goes on with a list, and
   Ctrl+B, Ctrl+I and Ctrl+U format. The text and its selection afterwards, or nothing for a key that is not one of
   them, which the field then takes as it does. Escape is for the place the note is in. */
export function keyOnNote(event: KeyboardEvent, typed: Typed): Typed | undefined {
  const main = (event.ctrlKey || event.metaKey) && !event.altKey;
  const key = event.key.toLowerCase();
  if (event.key === 'Tab') return indent(typed, event.shiftKey ? -1 : 1);
  if (event.key === 'Enter' && !event.shiftKey && !main) return enter(typed) ?? undefined;
  if (main && !event.shiftKey && KEYS[key]) return formatted(KEYS[key], typed);
  return undefined;
}
/* puts a text with its selection in the field */
export function putTyped(field: HTMLTextAreaElement, to: Typed): void {
  field.value = to.text;
  field.setSelectionRange(to.from, to.to);
  field.focus();
}

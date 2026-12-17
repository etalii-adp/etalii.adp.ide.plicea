/* What a note on a canvas looks like: its text, who added it and when, and, while it is selected, a bar over it and a
   corner to resize it by. */
import type { VNode } from 'preact';
import { ico } from '../symbols';
import type { Line } from './markdown';
import { Markdown } from './markdown.tsx';
import { iconColour, KINDS } from './kinds';
import type { Item, Note, NoteBox } from './types';
import { capital } from '../../../storage/text';

/* what a button of the bar does to the text that is being typed */
export type Format = 'bold' | 'italic' | 'underline' | 'bullet' | 'check' | 'in' | 'out';
const FORMATS: readonly (readonly [Format, title: string, shows: string | VNode])[] = [
  ['bold', 'Bold (Ctrl+B)', <b>B</b>],
  ['italic', 'Italic (Ctrl+I)', <i>I</i>],
  ['underline', 'Underline (Ctrl+U)', <u>U</u>],
  ['bullet', 'Bullets', ico('list')],
  ['check', 'Checkboxes', ico('checkbox')],
  ['out', 'Less indentation (Shift+Tab)', ico('outdent')],
  ['in', 'More indentation (Tab)', ico('indent')],
];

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

/* what a note asks for, each with the id of the note; a key and a button of the bar get the field the text is typed
   in */
export interface NoteActions {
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
export const NoteCard = ({
  view,
  colours,
  on,
}: {
  view: NoteView;
  colours: readonly string[];
  on: NoteActions;
}): VNode => {
  const note = view.note;
  const item = view.item;
  const field = (event: Event): HTMLTextAreaElement | null =>
    (event.currentTarget as HTMLElement).closest('.note')!.querySelector('textarea');
  return (
    <div
      class={`note n-${note.colour}${view.selected ? ' on' : ''}${view.editing ? ' editing' : ''}${item ? ' of' : ''}`}
      data-note={note.id}
      /* a note of an item is where arrows to that item end: it is found by its place, as the item's card is */
      data-i={item ? view.place : undefined}
      data-of={item?.id}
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
                  if (textarea) on.format(note.id, what, textarea);
                }}
              >
                {shows}
              </button>
            ))
          ) : (
            <button
              class="ib"
              data-do="edit"
              title="Edit (Enter)"
              aria-label="Edit"
              disabled={view.fileLocked || view.coming}
              onClick={() => on.edit(note.id)}
            >
              {ico('edit')}
            </button>
          )}
          <span class="nsep"></span>
          {colours.map(colour => (
            <button
              class={`nsw n-${colour}${colour === note.colour ? ' on' : ''}`}
              data-colour={colour}
              title={capital(colour)}
              aria-label={capital(colour)}
              aria-pressed={colour === note.colour}
              onPointerDown={keepFocus}
              onClick={() => on.colour(note.id, colour)}
            ></button>
          ))}
          <span class="nsep"></span>
          {item ? (
            /* a note of an item is not deleted: the item shows as its card again */
            <button
              class="ib"
              data-do="card"
              title="Show as Card"
              aria-label="Show as Card"
              onPointerDown={keepFocus}
              onClick={() => on.remove(note.id)}
            >
              {ico(KINDS[item.kind].icon)}
            </button>
          ) : (
            <button
              class="ib"
              data-do="delete"
              title="Delete (Del)"
              aria-label="Delete"
              onPointerDown={keepFocus}
              onClick={() => on.remove(note.id)}
            >
              {ico('x')}
            </button>
          )}
        </div>
      ) : (
        ''
      )}
      {item ? (
        <div class="nh" title={`${item.name}: its text is its own file`}>
          {ico(item.icon || KINDS[item.kind].icon, 'c-' + iconColour(item))}
          <b>{item.name}</b>
        </div>
      ) : (
        ''
      )}
      {view.editing ? (
        <textarea
          class="nt"
          value={view.draft}
          spellcheck={false}
          aria-label={item ? `Text of ${item.name}, as Markdown` : 'Text of the note, as Markdown'}
          placeholder="Type a note. **bold**, *italic*, - bullets, - [ ] checkboxes"
          onInput={event => on.input(note.id, event.currentTarget.value)}
          onKeyDown={event => on.key(note.id, event, event.currentTarget)}
          onBlur={() => on.done(note.id)}
        ></textarea>
      ) : (
        <div class="nb">
          {view.coming ? (
            <span class="nempty">Reading {item?.name}</span>
          ) : view.text.trim() ? (
            <Markdown
              lines={view.lines}
              tick={view.locked || view.fileLocked ? undefined : (box, checked) => on.tick(note.id, box, checked)}
            />
          ) : (
            <span class="nempty">{item ? `${item.name} is empty` : 'Empty note'}</span>
          )}
        </div>
      )}
      <div class="nf">
        <span class="nwho" title={`Added by ${note.author}`}>
          {note.author}
        </span>
        <time datetime={note.addedAt.toISOString()} title={view.whenInFull}>
          {view.when}
        </time>
      </div>
      {view.selected && !view.locked ? <span class="nrz" data-resize="" title="Drag to resize"></span> : ''}
    </div>
  );
};

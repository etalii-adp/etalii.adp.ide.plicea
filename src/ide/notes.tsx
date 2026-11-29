/* What a note on a canvas looks like: its text, who added it and when, and, while it is selected, a bar over it and a corner to resize it by. */
import type { VNode } from 'preact';
import { ico } from '../common/icons.tsx';
import type { Line } from './markdown';
import { Markdown } from './markdown.tsx';
import type { Note, NoteBox } from './types';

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

/* A note as the canvas shows it now: box is where it is and how large, which differs from the note's own while it is moved; draft is its text as far as it was typed, while it is edited; lines are its text as read; when says when it was added, in a few words and in full; locked is a note that cannot be changed. */
export interface NoteView {
  note: Note;
  box: NoteBox;
  selected: boolean;
  editing: boolean;
  draft: string;
  lines: readonly Line[];
  when: string;
  whenInFull: string;
  locked: boolean;
}

/* what a note asks for, each with the id of the note; a key and a button of the bar get the field the text is typed in */
export interface NoteActions {
  edit: (id: string) => void;
  remove: (id: string) => void;
  colour: (id: string, colour: string) => void;
  tick: (id: string, box: number, checked: boolean) => void;
  input: (id: string, text: string) => void;
  key: (id: string, e: KeyboardEvent, field: HTMLTextAreaElement) => void;
  format: (id: string, what: Format, field: HTMLTextAreaElement) => void;
  done: (id: string) => void;
}

const capital = (s: string): string => s[0].toUpperCase() + s.slice(1);
/* a button of the bar leaves the focus where it is, so the text stays selected for what the button does */
const keepFocus = (e: Event): void => e.preventDefault();

/* colours are the colours a note can have, by name */
export const NoteCard = ({
  view: v,
  colours,
  on,
}: {
  view: NoteView;
  colours: readonly string[];
  on: NoteActions;
}): VNode => {
  const n = v.note;
  const field = (e: Event): HTMLTextAreaElement | null =>
    (e.currentTarget as HTMLElement).closest('.note')!.querySelector('textarea');
  return (
    <div
      class={`note n-${n.colour}${v.selected ? ' on' : ''}${v.editing ? ' editing' : ''}`}
      data-note={n.id}
      style={`left:${v.box.x}px;top:${v.box.y}px;width:${v.box.width}px;height:${v.box.height}px`}
    >
      {v.selected && !v.locked ? (
        <div class="nbar" role="toolbar" aria-label="Note">
          {v.editing ? (
            FORMATS.map(([what, title, shows]) => (
              <button
                class="ib"
                data-format={what}
                title={title}
                aria-label={title}
                onPointerDown={keepFocus}
                onClick={e => {
                  const f = field(e);
                  if (f) on.format(n.id, what, f);
                }}
              >
                {shows}
              </button>
            ))
          ) : (
            <button class="ib" data-do="edit" title="Edit (Enter)" aria-label="Edit" onClick={() => on.edit(n.id)}>
              {ico('edit')}
            </button>
          )}
          <span class="nsep"></span>
          {colours.map(c => (
            <button
              class={`nsw n-${c}${c === n.colour ? ' on' : ''}`}
              data-colour={c}
              title={capital(c)}
              aria-label={capital(c)}
              aria-pressed={c === n.colour}
              onPointerDown={keepFocus}
              onClick={() => on.colour(n.id, c)}
            ></button>
          ))}
          <span class="nsep"></span>
          <button
            class="ib"
            data-do="delete"
            title="Delete (Del)"
            aria-label="Delete"
            onPointerDown={keepFocus}
            onClick={() => on.remove(n.id)}
          >
            {ico('x')}
          </button>
        </div>
      ) : (
        ''
      )}
      {v.editing ? (
        <textarea
          class="nt"
          value={v.draft}
          spellcheck={false}
          aria-label="Text of the note, as Markdown"
          placeholder="Type a note. **bold**, *italic*, - bullets, - [ ] checkboxes"
          onInput={e => on.input(n.id, e.currentTarget.value)}
          onKeyDown={e => on.key(n.id, e, e.currentTarget)}
          onBlur={() => on.done(n.id)}
        ></textarea>
      ) : (
        <div class="nb">
          {n.text.trim() ? (
            <Markdown lines={v.lines} tick={v.locked ? undefined : (box, checked) => on.tick(n.id, box, checked)} />
          ) : (
            <span class="nempty">Empty note</span>
          )}
        </div>
      )}
      <div class="nf">
        <span class="nwho" title={`Added by ${n.author}`}>
          {n.author}
        </span>
        <time datetime={n.addedAt.toISOString()} title={v.whenInFull}>
          {v.when}
        </time>
      </div>
      {v.selected && !v.locked ? <span class="nrz" data-resize="" title="Drag to resize"></span> : ''}
    </div>
  );
};

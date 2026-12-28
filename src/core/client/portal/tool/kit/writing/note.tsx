/* What a note looks like, on a canvas and in every tool that has notes of its own (a mind map): its text as Markdown,
   who added it and when, and, while it is selected, a bar over it with the buttons that format its text, its colours
   and the one that deletes it, and a corner to resize it by. What the buttons and keys do to the text that is typed is
   here too, so that a note is typed in alike wherever it is. Nothing here knows where a note is kept. */
import type { VNode } from 'preact';
import { ico } from '../../../symbols';
import { Markdown } from './markdown.tsx';
import { capital } from '../../../../../storage/text';
import { type Format, type StickyView, type StickyActions, keepFocus, useStickyNote } from './note';

/* the buttons of the bar while a note is typed in; their icons are made when they are drawn, once the page has its
   symbols */
const FORMATS: ReadonlyArray<readonly [Format, title: string, shows: () => string | VNode]> = [
  ['bold', 'Bold (Ctrl+B)', () => <b>B</b>],
  ['italic', 'Italic (Ctrl+I)', () => <i>I</i>],
  ['underline', 'Underline (Ctrl+U)', () => <u>U</u>],
  ['bullet', 'Bullets', () => ico('list')],
  ['check', 'Checkboxes', () => ico('checkbox')],
  ['out', 'Less indentation (Shift+Tab)', () => ico('outdent')],
  ['in', 'More indentation (Tab)', () => ico('indent')],
];

/* colours are the colours a note can have, by name */
export const StickyNote = (props: { view: StickyView; colours: readonly string[]; on: StickyActions }): VNode => {
  const { field, head, view, colours, on } = useStickyNote(props);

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
                  if (textarea) {
                    on.format(view.id, what, textarea);
                  }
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
              onClick={() => {
                on.edit(view.id);
              }}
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
              onClick={() => {
                on.colour(view.id, colour);
              }}
            ></button>
          ))}
          <span class="nsep"></span>
          <button
            class="ib"
            data-do={view.removal?.do ?? 'delete'}
            title={view.removal?.title ?? 'Delete (Del)'}
            aria-label={view.removal?.title ?? 'Delete'}
            onPointerDown={keepFocus}
            onClick={() => {
              on.remove(view.id);
            }}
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
          onInput={event => {
            on.input(view.id, event.currentTarget.value);
          }}
          onKeyDown={event => {
            on.key(view.id, event, event.currentTarget);
          }}
          onBlur={() => {
            on.done(view.id);
          }}
        ></textarea>
      ) : (
        <div class="nb">
          {view.coming ? (
            <span class="nempty">Reading {head?.name}</span>
          ) : view.text.trim() ? (
            <Markdown
              lines={view.lines}
              tick={
                view.locked || view.fileLocked
                  ? undefined
                  : (box, checked) => {
                      on.tick(view.id, box, checked);
                    }
              }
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

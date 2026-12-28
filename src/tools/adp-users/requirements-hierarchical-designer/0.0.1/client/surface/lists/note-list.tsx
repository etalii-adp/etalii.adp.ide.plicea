import type { VNode } from 'preact';
import { focused } from '../events';
import type { ReactNode } from '../events';
import { createPortal } from 'preact';
import {
  type NoteListProps,
  type Draft,
  RESOLVE_ICON,
  REOPEN_ICON,
  CHANGE_ICON,
  REMOVE_ICON,
  useNoteList,
  useNoteRow,
  type KindChoiceProps,
  useKindChoice,
} from './note-list';

/**
 * The list of a box's notes, opened from its icon (FR-016): each with its kind, the number it is about, its text and its
 * detail, resolved ones too; each changed, resolved or reopened, or removed by the icons beside it; and a new one added
 * at the bottom, its kind above its text and the add below them. A gesture is sent as soon as it is made; what the file
 * then says is the page's next model. Escape, wherever the focus is, or a click outside closes it.
 *
 * It is drawn at the document's top, above every pane, and placed under the box's icons, in the window: inside the page
 * it was cut off by the page's own edges, behind the panes beside it.
 */
export function NoteList(props: NoteListProps): VNode {
  const { notes, number, definition, canEdit, onGesture } = props;
  const { kinds, operations, words, changing, setChanging, adding, setAdding, ref, spot, place, onKeyDown, add, save } =
    useNoteList(props);
  return (
    <span ref={spot} class="hs-note-spot">
      {createPortal(
        <div
          ref={ref}
          class="hs-note-list hs-tokens"
          role="dialog"
          aria-label={`${words.list} of ${number}`}
          style={place === null ? { visibility: 'hidden' } : { left: `${place.left}px`, top: `${place.top}px` }}
          onKeyDown={onKeyDown}
          onClick={event => {
            event.stopPropagation();
          }}
          onDblClick={event => event.stopPropagation()}
          onPointerDown={event => {
            event.stopPropagation();
          }}
        >
          <ul class="hs-notes">
            {notes.map(note => {
              const icon = definition.noteIcons[note.kind] ?? definition.severalNotesIcon;
              if (changing?.noteId === note.id) {
                const { draft } = changing;
                const set = (next: Partial<Draft>) => {
                  setChanging({ noteId: note.id, draft: { ...draft, ...next } });
                };
                return (
                  <li key={note.id} class="hs-note hs-note-changing">
                    <KindChoice
                      kinds={kinds}
                      icons={definition.noteIcons}
                      fallback={definition.severalNotesIcon}
                      value={draft.kind}
                      label={`Kind of ${note.about}`}
                      onChange={kind => {
                        set({ kind });
                      }}
                    />
                    <textarea
                      ref={focused}
                      class="hs-field hs-note-text-field"
                      aria-label={`Text about ${note.about}`}
                      rows={3}
                      value={draft.text}
                      onInput={event => {
                        set({ text: event.currentTarget.value.replace(/\r?\n/g, ' ') });
                      }}
                      onKeyDown={event => {
                        if (event.key === 'Enter') {
                          event.preventDefault();
                          save();
                        }
                      }}
                    />
                    <textarea
                      class="hs-field hs-field-multiline"
                      aria-label={`Detail about ${note.about}`}
                      rows={2}
                      value={draft.detail}
                      onInput={event => {
                        set({ detail: event.currentTarget.value });
                      }}
                    />
                    <div class="hs-note-buttons">
                      <button
                        type="button"
                        class="dialog-button dialog-button-neutral hs-note-button"
                        onClick={() => {
                          setChanging(null);
                        }}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        class="dialog-button dialog-button-primary hs-note-button"
                        onClick={save}
                        disabled={draft.text.trim() === ''}
                      >
                        {words.change}
                      </button>
                    </div>
                  </li>
                );
              }
              return (
                <NoteRow
                  key={note.id}
                  resolved={note.resolved}
                  actions={
                    canEdit && (
                      <>
                        <NoteAction
                          icon={note.resolved ? REOPEN_ICON : RESOLVE_ICON}
                          label={note.resolved ? words.reopen : words.resolve}
                          onClick={() => onGesture(operations.resolve, note.id, {})}
                        />
                        <NoteAction
                          icon={CHANGE_ICON}
                          label={words.change}
                          onClick={() => {
                            setChanging({
                              noteId: note.id,
                              draft: { kind: note.kind, text: note.text, detail: note.detail },
                            });
                          }}
                        />
                        <NoteAction
                          icon={REMOVE_ICON}
                          label={words.remove}
                          onClick={() => onGesture(operations.remove, note.id, {})}
                        />
                      </>
                    )
                  }
                >
                  <div class="hs-note-head">
                    <span class={`mdi ${icon}`} role="img" aria-label={note.kind} title={note.kind} />
                    <span class="hs-number">{note.about}</span>
                    <span class="hs-note-text">{note.text}</span>
                  </div>
                  {note.detail !== '' && <p class="hs-note-detail">{note.detail}</p>}
                </NoteRow>
              );
            })}
          </ul>
          {canEdit && (
            <div class="hs-note-new">
              <KindChoice
                kinds={kinds}
                icons={definition.noteIcons}
                fallback={definition.severalNotesIcon}
                value={adding.kind}
                label={`Kind of the new one about ${number}`}
                onChange={kind => {
                  setAdding({ ...adding, kind });
                }}
              />
              <textarea
                class="hs-field hs-note-text-field"
                aria-label={`${words.add} about ${number}`}
                placeholder={words.add}
                rows={3}
                value={adding.text}
                onInput={event => {
                  setAdding({ ...adding, text: event.currentTarget.value.replace(/\r?\n/g, ' ') });
                }}
                onKeyDown={event => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    add();
                  }
                }}
              />
              <div class="hs-note-buttons">
                <button
                  type="button"
                  class="dialog-button dialog-button-primary hs-note-button"
                  onClick={add}
                  disabled={adding.text.trim() === ''}
                >
                  Add
                </button>
              </div>
            </div>
          )}
        </div>,
        document.body,
      )}
    </span>
  );
}

/**
 * One note with its controls: beside it, one above the other, when it takes several lines, and under it, side by side,
 * when it takes one, both at its right.
 */
function NoteRow(props: { resolved: boolean; actions: ReactNode; children: ReactNode }) {
  const { resolved, actions, children } = props;
  const { body, tall } = useNoteRow();
  return (
    <li class={`hs-note${resolved ? ' hs-note-resolved' : ''}${tall ? ' hs-note-tall' : ''}`}>
      <div ref={body} class="hs-note-body">
        {children}
      </div>
      {actions !== false && <div class="hs-note-actions">{actions}</div>}
    </li>
  );
}

function NoteAction({ icon, label, onClick }: { icon: string; label: string; onClick: () => void }) {
  return (
    <button type="button" class={`mdi ${icon} hs-note-action`} aria-label={label} title={label} onClick={onClick} />
  );
}

/** The kind of a note, each with its icon to its left: a button that opens the kinds, chosen by click or by keys. */
function KindChoice(props: KindChoiceProps) {
  const { kinds, value, label } = props;
  const { open, setOpen, active, setActive, iconOf, choose, onKeyDown } = useKindChoice(props);
  return (
    <div class="hs-kind" role="presentation" onKeyDown={onKeyDown}>
      <button
        type="button"
        role="combobox"
        class="hs-field hs-kind-button"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          setActive(Math.max(0, kinds.indexOf(value)));
          setOpen(current => !current);
        }}
      >
        <span class={`mdi ${iconOf(value)}`} aria-hidden="true" />
        <span class="hs-kind-name">{value}</span>
        <span class="mdi mdi-chevron-down hs-kind-chevron" aria-hidden="true" />
      </button>
      {open && (
        <ul class="hs-kind-list" role="listbox" aria-label={label}>
          {kinds.map((kind, at) => (
            <li
              key={kind}
              role="option"
              aria-selected={kind === value}
              class={`hs-kind-option${at === active ? ' hs-kind-active' : ''}`}
              onPointerEnter={() => {
                setActive(at);
              }}
              onClick={() => {
                choose(kind);
              }}
            >
              <span class={`mdi ${iconOf(kind)}`} aria-hidden="true" />
              <span>{kind}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

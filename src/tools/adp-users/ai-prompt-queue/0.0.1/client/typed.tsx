/* The text of a prompt as it is typed, and the fields above the queue. */
import type { RefObject, VNode } from 'preact';
import { grown, useTyped } from './opened';
import { usePrompt } from './drawn-queue-view';
import { Markdown } from '../../../../base/library-markdown/0.0.1/client/public';

/* A field typed in: what is typed is its own until it is left, so that the view drawn again meanwhile, as when another
   change arrives, keeps it; leaving it hands what it holds over once, where it changed, as one step of Undo. Enter
   leaves a field of one line. Undo and Redo in a field are the page's, never the browser's: the browser keeps one
   history of the typing in every field of the page, and taking a step of it back would change another entry's field
   behind the queue's back, where the file never hears of it. What was typed is handed over first, so that it is the
   step Undo takes back, and the caret stays in the field. */
export const Typed = (props: {
  value: string;
  many?: boolean | undefined;
  commit: (to: string) => void;
  undo: (redo: boolean) => void;
  /* where the field of several lines is kept, for who puts the caret in it */
  field?: RefObject<HTMLTextAreaElement | null>;
  class: string;
  readOnly: boolean;
  placeholder?: string;
  'aria-label'?: string;
  'data-field'?: string;
  rows?: number | undefined;
}): VNode => {
  const { draft, typeIn, done, steps, value, many, field, rest } = useTyped(props);

  return many ? (
    <textarea
      {...rest}
      value={draft ?? value}
      ref={area => {
        grown(area);
        if (field) {
          field.current = area;
        }
      }}
      onInput={event => {
        typeIn(event.currentTarget.value);
        grown(event.currentTarget);
      }}
      onBlur={event => {
        done(event.currentTarget.value);
      }}
      {...steps}
    />
  ) : (
    <input
      {...rest}
      value={draft ?? value}
      onInput={event => {
        typeIn(event.currentTarget.value);
      }}
      onBlur={event => {
        done(event.currentTarget.value);
      }}
      onBeforeInput={steps.onBeforeInput}
      onKeyDown={event => {
        if (event.key === 'Enter' && !event.ctrlKey && !event.metaKey) {
          event.currentTarget.blur();
        } else {
          steps.onKeyDown(event);
        }
      }}
    />
  );
};

/* The prompt of an entry: its text shown as Markdown reads, and typed in as the text it is. A press on it, or the focus
   reaching it by the keyboard, puts it in its field, with the caret where the text ends; leaving the field shows it as
   Markdown again. A prompt with no text, and one that takes the caret, is its field at once. What is written is the
   text as it was typed, so the file nests it as it always did. A link opens outside the queue. */
export const Prompt = (props: {
  value: string;
  readOnly: boolean;
  commit: (to: string) => void;
  undo: (redo: boolean) => void;
}): VNode => {
  const { value, readOnly, commit, undo, typing, type, field, tree } = usePrompt(props);

  if (typing || !tree) {
    return (
      <div
        class="pq-typing"
        onFocusOut={event => {
          if (!event.currentTarget.contains(event.relatedTarget as Node)) {
            type(false);
          }
        }}
      >
        <Typed
          class="in pq-prompt"
          aria-label="Prompt"
          placeholder="Prompt"
          many
          rows={1}
          readOnly={readOnly}
          value={value}
          commit={commit}
          undo={undo}
          field={field}
        />
      </div>
    );
  }
  return (
    <div
      class="pq-md"
      role="textbox"
      aria-label="Prompt"
      aria-multiline="true"
      aria-readonly={readOnly}
      tabIndex={0}
      data-field="prompt"
      onMouseDown={event => {
        if ((event.target as Element).closest('a')) {
          event.preventDefault();
        }
      }}
      onFocus={() => {
        if (!readOnly) {
          type(true);
        }
      }}
      onClick={event => {
        if (!readOnly && !(event.target as Element).closest('a')) {
          type(true);
        }
      }}
    >
      <Markdown
        tree={tree}
        follow={address => /^https?:/i.test(address) && window.open(address, '_blank', 'noopener')}
      />
    </div>
  );
};

/* A field of the header: one line, or several for the preamble; written when it is left. */
export const HeaderField = ({
  label,
  value,
  many,
  locked,
  set,
  undo,
  name,
}: {
  label: string;
  value: string;
  many?: boolean;
  locked: boolean;
  set: (to: string) => void;
  undo: (redo: boolean) => void;
  name: string;
}): VNode => (
  <label class="pq-field">
    <span class="pq-label">{label}</span>
    <Typed
      class={many ? 'in pq-text' : 'in'}
      data-field={name}
      many={many}
      rows={many ? 2 : undefined}
      readOnly={locked}
      value={value}
      commit={set}
      undo={undo}
    />
  </label>
);

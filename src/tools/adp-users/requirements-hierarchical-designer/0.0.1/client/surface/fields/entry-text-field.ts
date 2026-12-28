import type { Dispatch, StateUpdater } from 'preact/hooks';
import type { RefObject } from 'preact';
import type { FocusEvent, KeyboardEvent, MouseEvent } from '../events';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { SurfaceNode } from '../../../format/model';
import { CONFLICT_BAR } from '../dialogs/conflict-bar';
import { REFERENCE_LOOKUP } from '../boxes/reference-lookup';

export interface EntryTextFieldProps {
  /** The text being typed. */
  text: string;
  /** A description holds lines; a title is one. */
  multiline: boolean;
  /** What the field is, for a screen reader: "Title of REQ-0004". */
  label: string;
  onChange: (text: string) => void;
  /** Keeps the text: Enter for a title, Ctrl+Enter for a description, or leaving the field. */
  onCommit: () => void;
  /** Drops the text: Escape. */
  onCancel: () => void;
  /** What `#` offers to refer to (FR-017); absent where the text holds no references. */
  references?: readonly SurfaceNode[] | undefined;
}

/* what EntryTextField is drawn with (useEntryTextField) */
export interface DrawnEntryTextField {
  lookupAt: number | null;
  setLookupAt: Dispatch<StateUpdater<number | null>>;
  caret: RefObject<number | null>;
  leave: (event: FocusEvent) => void;
  change: (typed: string, typedAt: number) => void;
  shared: {
    ref: RefObject<HTMLTextAreaElement | null>;
    className: string;
    'aria-label': string;
    value: string;
    onClick: (event: MouseEvent) => void;
    onDblClick: (event: MouseEvent) => void;
    onBlur: (event: FocusEvent) => void;
    onKeyDown: (event: KeyboardEvent) => void;
  };
}

/* what EntryTextField shows and does, for its template */
export function useEntryTextField(props: EntryTextFieldProps): DrawnEntryTextField {
  const { text, multiline, label, onChange, onCommit, onCancel, references } = props;
  const ref = useRef<HTMLTextAreaElement>(null);
  // Leaving the field by Escape is no commit, though the blur that follows looks like one.
  const cancelled = useRef(false);
  // Where the `#` that opened the lookup stands, while it is open.
  const [lookupAt, setLookupAt] = useState<number | null>(null);
  // Where the caret goes once the text that a pick or a closed lookup leaves has arrived.
  const caret = useRef<number | null>(null);

  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);

  // As high as the text wraps to, as the text it replaced was. A description stands in a column that may leave it more,
  // which it grows into, so it is measured without growing; a title grows only along its line, which gives it its width.
  useLayoutEffect(() => {
    const field = ref.current;
    if (field !== null) {
      if (multiline) {
        field.style.flexGrow = '0';
      }
      field.style.height = 'auto';
      field.style.height = `${field.scrollHeight + field.offsetHeight - field.clientHeight}px`;
      field.style.flexGrow = '';
    }
  }, [text, multiline]);

  useEffect(() => {
    if (caret.current !== null && lookupAt === null) {
      ref.current?.focus();
      ref.current?.setSelectionRange(caret.current, caret.current);
      caret.current = null;
    }
  }, [text, lookupAt]);

  /** Leaving the field and its lookup keeps the text, unless it was dropped or the bar of an outside change took the focus. */
  const leave = (event: FocusEvent) => {
    const to = event.relatedTarget instanceof Element ? event.relatedTarget : null;
    // A lookup that is closing gives the focus back to the field; its going is no leaving.
    if (
      cancelled.current ||
      caret.current !== null ||
      to?.closest(`.${CONFLICT_BAR}`) ||
      to?.closest(`.${REFERENCE_LOOKUP}`) ||
      (to !== null && to === ref.current)
    ) {
      return;
    }
    setLookupAt(null);
    onCommit();
  };

  const change = (typed: string, typedAt: number) => {
    const value = multiline ? typed : typed.replace(/\r?\n/g, ' ');
    const selection = Math.min(typedAt, value.length);
    // One `#` typed into the text, and nothing else changed.
    const at = selection - 1;
    if (
      references !== undefined &&
      value.length === text.length + 1 &&
      value[at] === '#' &&
      value.slice(0, at) + value.slice(at + 1) === text
    ) {
      setLookupAt(at);
    }
    onChange(value);
  };

  const shared = {
    ref,
    className: `hs-field hs-field-inplace${multiline ? ' hs-field-multiline' : ' hs-field-title'}`,
    'aria-label': label,
    value: text,
    onClick: (event: MouseEvent) => {
      event.stopPropagation();
    },
    onDblClick: (event: MouseEvent) => {
      event.stopPropagation();
    },
    onBlur: leave,
    onKeyDown: (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        cancelled.current = true;
        onCancel();
      } else if (event.key === 'Enter' && (!multiline || event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        onCommit();
      }
    },
  };
  return { lookupAt, setLookupAt, caret, leave, change, shared };
}

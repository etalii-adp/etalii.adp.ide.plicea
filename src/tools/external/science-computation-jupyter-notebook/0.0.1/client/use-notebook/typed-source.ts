/* What is typed in a cell, from the key until the notebook shows it. A change of the file takes a moment, and the page
   draws the notebook as it was until the change is there, so what was typed is let go only once the cell's source is
   another than the one it was written over: let go at the write, the field fell back to the source of before, and typing
   on wrote that over what was typed. What was not written yet is written when the page goes. */
import { type Dispatch, type StateUpdater, useEffect, useRef, useState } from 'preact/hooks';
import type { RefObject } from 'preact';
import { type Read, indexOfKey } from '../shared';

/** What is typed in a cell: the cell, its text, and the source it was written over once it was. */
export interface Draft {
  readonly key: string;
  readonly text: string;
  readonly over?: string | undefined;
}

/** The draft as it is once it was written over a source: one that was typed in since is another, and is not written. */
export const writtenOver =
  (key: string, text: string, over: string) =>
  (draft: Draft | null): Draft | null =>
    draft?.key !== key || draft.text !== text ? draft : over === text ? null : { ...draft, over };

/** The draft as it is once the cell has a source: none once what was written arrived, or something else did. */
export const draftBeside = (draft: Draft | null, source: string | undefined): Draft | null =>
  draft?.over !== undefined && source !== draft.over ? null : draft;

/** Where the caret of a field goes when its text becomes another: the same place, whether what changed is before or
    after it. */
export const caretAt = (was: string, at: number, text: string): number =>
  !text.startsWith(was.slice(0, at)) && text.endsWith(was.slice(at))
    ? text.length - (was.length - at)
    : Math.min(at, text.length);

/** What the page of a notebook keeps of the typing in its cells. */
export interface TypedSource {
  readonly timer: RefObject<ReturnType<typeof setTimeout> | undefined>;
  readonly draft: Draft | null;
  readonly setDraft: Dispatch<StateUpdater<Draft | null>>;
  /* writes what was typed, as the last drawing would */
  readonly writes: RefObject<() => void>;
}

/** What the page of a notebook keeps of the typing in its cells. */
export function useTypedSource(
  read: Read | null,
  editing: string | null,
  column: RefObject<HTMLDivElement | null>,
): TypedSource {
  const [draft, setDraft] = useState<Draft | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const writes = useRef<() => void>(() => undefined);
  const sourceOf = (key: string): string | undefined => {
    const index = read ? indexOfKey(read.notebook, key) : undefined;
    return index === undefined ? undefined : read?.notebook.cells[index]?.source;
  };
  useEffect(() => {
    if (draft && !draftBeside(draft, sourceOf(draft.key))) {
      setDraft(null);
    }
  }, [draft, read]);
  /* The page leaves a field somebody types in as it is while it draws (dom.ts). With nothing typed that is not in the
     notebook, the field follows the cell, as Undo or somebody else changed it: what is typed next is typed on that. */
  useEffect(() => {
    const field = column.current?.querySelector<HTMLTextAreaElement>('textarea.jn-typed');
    const source = editing === null ? undefined : sourceOf(editing);
    if (draft || !field || source === undefined || field.value === source) {
      return;
    }
    const at = caretAt(field.value, field.selectionStart, source);
    field.value = source;
    field.setSelectionRange(at, at);
  }, [draft, read, editing]);
  useEffect(
    () => () => {
      writes.current();
    },
    [],
  );
  return { timer, draft, setDraft, writes };
}

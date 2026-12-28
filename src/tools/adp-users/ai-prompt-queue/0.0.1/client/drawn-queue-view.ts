/* What is handed to the drawing of a prompt queue. */
import { type Dispatch, type StateUpdater, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { RefObject } from 'preact';
import type { Root } from 'mdast';
import { treeOf } from '../../../../base/library-markdown/0.0.1/client/public';
import type { QueuePage } from './opened';
import type { Entry, EntryState, Queue } from '../format/queue';
import type { QueueFilter, QueueTab } from './filter';
import type { Collaborator, KeyScope, Presence, Together } from '../../../../../core/client/portal/tool/kit';

/* what Prompt shows and what its events do, worked out before it is drawn */
export function usePrompt({
  value,
  readOnly,
  commit,
  undo,
}: {
  value: string;
  readOnly: boolean;
  commit: (to: string) => void;
  undo: (redo: boolean) => void;
}): {
  value: string;
  readOnly: boolean;
  commit: (to: string) => void;
  undo: (redo: boolean) => void;
  typing: boolean;
  type: Dispatch<StateUpdater<boolean>>;
  field: RefObject<HTMLTextAreaElement | null>;
  tree: Root | undefined;
} {
  const [typing, type] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    if (!typing || !field.current) {
      return;
    }
    field.current.focus();
    field.current.setSelectionRange(field.current.value.length, field.current.value.length);
  }, [typing]);
  const tree = useMemo(() => (value.trim() ? treeOf(value) : undefined), [value]);
  return { value, readOnly, commit, undo, typing, type, field, tree };
}

/* what QueueView is drawn with (useQueueView) */
export interface DrawnQueueView {
  page: QueuePage;
  unfolded: boolean;
  unfold: Dispatch<StateUpdater<boolean>>;
  queue: Queue;
  locked: boolean;
  filter: QueueFilter;
  finding: boolean;
  seek: Dispatch<StateUpdater<boolean>>;
  typeWidth: number | null;
  selected: readonly string[];
  dragged: readonly number[] | null;
  drag: Dispatch<StateUpdater<readonly number[] | null>>;
  over: number | null;
  overAt: Dispatch<StateUpdater<number | null>>;
  list: RefObject<HTMLDivElement | null>;
  together: Together | undefined;
  shared: Presence | null;
  pickedBy: Map<string, Collaborator>;
  ordered: boolean;
  shown: Entry[];
  shownKeys: Set<string>;
  ats: number[];
  now: RefObject<string>;
  write: (next: string, label: string) => void;
  undo: (redo: boolean) => void;
  writeInPlace: (next: string, label: string) => void;
  setFilter: (next: QueueFilter) => void;
  pickAt: (next: string, places: readonly number[], focus?: boolean) => void;
  add: (before?: number, type?: string, prompt?: string) => void;
  setState: (on: readonly number[], state: EntryState) => void;
  click: (entry: Entry, event: MouseEvent) => void;
  menuOfQueue: (event: MouseEvent) => void;
  menuOf: (entry: Entry, event: MouseEvent) => void;
  keys: KeyScope;
  typingKeys: (event: KeyboardEvent) => void;
  paste: (event: ClipboardEvent) => void;
  resizeType: (event: PointerEvent) => void;
  resetType: () => void;
  counts: Record<QueueTab, number>;
}

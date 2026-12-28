/* The menus of a prompt queue, its keys, what is pasted into it, and the width of its columns. */
import { type Entry, STATES } from '../../format/queue';
import {
  type Edits,
  KEYS,
  type KeyScope,
  type MenuEntry,
  follow,
  pressed,
} from '../../../../../../core/client/portal/tool/kit';
import { type QueueTab, STATE_NAMES, TYPE_WIDTHS, countsOf } from '../filter';
import { LOOKS, NOT_MOVED, type QueuePage, typing } from '../opened';
import { useLayoutEffect, useRef } from 'preact/hooks';
import type { QueueState } from './queue-state';

/** What the other parts of the page take from here. */
export interface QueueKeys {
  readonly menuOf: (entry: Entry, event: MouseEvent) => void;
  readonly keys: KeyScope;
  readonly typingKeys: (event: KeyboardEvent) => void;
  readonly paste: (event: ClipboardEvent) => void;
  readonly resizeType: (event: PointerEvent) => void;
  readonly resetType: () => void;
  readonly counts: Record<QueueTab, number>;
}

/** The menus of a prompt queue, its keys, what is pasted into it, and the width of its columns. */
export function useQueueKeys(
  page: QueuePage,
  {
    selected,
    picked,
    ats,
    select,
    anchor,
    copy,
    setState,
    add,
    queue,
    ordered,
    move,
    remove,
    collaborateEntry,
    shown,
    caret,
    list,
    caretTo,
    locked,
    widen,
  }: QueueState,
): QueueKeys {
  /* the context menu of a row: on what is selected where the row is, and on the row alone where it is not */
  const menuOf = (entry: Entry, event: MouseEvent): void => {
    event.preventDefault();
    const on = selected.includes(entry.key) && picked.length ? ats : [entry.at];
    if (!selected.includes(entry.key)) {
      select([entry.key]);
      anchor.current = entry.key;
    }
    page.menu(entriesFor(on), event.clientX, event.clientY);
  };
  /* what can be done to some entries: their context menu, whose keys are the queue's while they are selected */
  const entriesFor = (on: readonly number[]): MenuEntry[] => {
    const why = page.locked ?? undefined;
    const first = Math.min(...on);
    const last = Math.max(...on);
    return [
      { label: 'Copy', shortcut: KEYS.copy, icon: 'copy', action: () => void copy(on) },
      {
        label: 'Copy + Set state to "Processing"',
        icon: 'clipboard',
        disabled: why,
        action: () => void copy(on, true),
      },
      {
        label: 'Set state',
        icon: 'check',
        disabled: why,
        submenu: STATES.map(state => ({
          label: STATE_NAMES[state],
          icon: LOOKS[state].icon,
          action: () => {
            setState(on, state);
          },
        })),
      },
      '-',
      {
        label: 'Add entry above',
        disabled: why,
        action: () => {
          add(first, queue.entries[first]?.type ?? '');
        },
      },
      {
        label: 'Add entry below',
        shortcut: KEYS.addEntry,
        disabled: why,
        action: () => {
          add(last + 1 < queue.entries.length ? last + 1 : undefined, queue.entries[last]?.type ?? '');
        },
      },
      '-',
      {
        label: 'Move up',
        shortcut: KEYS.moveUp,
        disabled: why ?? (ordered ? NOT_MOVED : first === 0),
        action: () => {
          move(on, -1);
        },
      },
      {
        label: 'Move down',
        shortcut: KEYS.moveDown,
        disabled: why ?? (ordered ? NOT_MOVED : last === queue.entries.length - 1),
        action: () => {
          move(on, 1);
        },
      },
      '-',
      {
        label: 'Delete',
        shortcut: KEYS.remove,
        disabled: why,
        action: () => {
          remove(on);
        },
      },
      ...collaborateEntry(),
    ];
  };
  /* the Edit menu and its keys, while the queue shows */
  const editsRef = useRef<() => Edits>(() => ({}));
  editsRef.current = (): Edits => ({
    copy: ats.length ? () => void copy(ats) : 'Select the entries to copy',
    selectAll: () => {
      select(shown.map(entry => entry.key));
    },
    remove:
      page.locked ??
      (ats.length
        ? () => {
            remove(ats);
          }
        : 'Select the entries to delete'),
  });
  /* taken again with every drawing: the page lets go of what a document took each time it draws it, as when the
     storage tells of a change, while this view stays as it is */
  useLayoutEffect(() => {
    page.edits(() => editsRef.current());
  });
  /* the prompt of a new entry takes the caret once it is drawn */
  useLayoutEffect(() => {
    if (!caret) {
      return;
    }
    const area = list.current?.querySelector<HTMLTextAreaElement>(`[data-key="${CSS.escape(caret)}"] .pq-prompt`);
    if (area) {
      area.focus();
      area.scrollIntoView({ block: 'nearest' });
    }
    caretTo('');
  }, [caret]);
  /* in the prompt that is typed in, the key of Add Entry (Ctrl+Enter) adds an entry below it and Escape leaves the
     typing */
  const typingKeys = (event: KeyboardEvent): void => {
    if (!typing(event.target)) {
      return;
    }
    if (pressed(event, KEYS.addEntry)) {
      event.preventDefault();
      /* what was typed is handed over first, so that the entry is added to the text that holds it */
      (event.target as HTMLElement).blur();
      const row = (event.target as HTMLElement).closest<HTMLElement>('[data-key]');
      const entry = queue.entries.find(one => one.key === row?.dataset.key);
      if (entry) {
        add(entry.at + 1 < queue.entries.length ? entry.at + 1 : undefined, entry.type);
      } else {
        add();
      }
    } else if (event.key === 'Escape') {
      (event.target as HTMLElement).blur();
    }
  };
  /* the keys of the queue (keys.ts): those of the menu of the entries that are selected, and besides them Escape, which
     selects none, and the arrows, which go from entry to entry */
  const keys: KeyScope = {
    commands: () =>
      ats.length
        ? entriesFor(ats)
        : [
            {
              shortcut: KEYS.addEntry,
              disabled: page.locked,
              action: () => {
                add();
              },
            },
          ],
    keys: event => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) {
        return false;
      }
      if (event.key === 'Escape') {
        select([]);
      } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
        const at = shown.findIndex(entry => entry.key === anchor.current);
        const next = shown[Math.max(0, Math.min(shown.length - 1, at + (event.key === 'ArrowUp' ? -1 : 1)))];
        if (next) {
          select([next.key]);
          anchor.current = next.key;
        }
      } else {
        return false;
      }
      return true;
    },
  };
  /* text pasted where nothing is typed is a new entry under the selection, or at the end */
  const paste = (event: ClipboardEvent): void => {
    if (typing(event.target) || locked) {
      return;
    }
    const pasted = event.clipboardData?.getData('text/plain') ?? '';
    if (!pasted.trim()) {
      return;
    }
    event.preventDefault();
    const last = ats.at(-1);
    add(last !== undefined && last + 1 < queue.entries.length ? last + 1 : undefined, '', pasted);
  };
  /* ---- the Type column ---- */
  /* Its right border is dragged: the column follows the pointer, between the narrowest and the widest it may be, and
     its width is kept once the border is let go. A double click gives it back the width it has at first. */
  const resizeType = (event: PointerEvent): void => {
    const handle = event.currentTarget as HTMLElement;
    const column = handle.parentElement;
    if (event.button !== 0 || !column) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const from = column.getBoundingClientRect().width;
    let width = Math.round(from);
    follow(event, handle, {
      move(dx) {
        width = Math.round(Math.min(TYPE_WIDTHS.most, Math.max(TYPE_WIDTHS.least, from + dx)));
        widen(width);
      },
      up() {
        page.keepTypeWidth(width);
      },
      cancel() {
        widen(page.typeWidth);
      },
    });
  };
  const resetType = (): void => {
    widen(null);
    page.keepTypeWidth(null);
  };
  const counts = countsOf(queue);
  return { menuOf, keys, typingKeys, paste, resizeType, resetType, counts };
}

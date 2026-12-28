/* What a prompt queue does: its rows, its keys, dragging, sorting and copying. */
import { LOOKS, NOT_MOVED, type QueuePage, entries, prompts, sharedId, typing } from './opened';
import type { DrawnQueueView } from './drawn-queue-view';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import {
  type Entry,
  type EntryState,
  type Queue,
  STATES,
  addedEntry,
  changedEntries,
  copiedText,
  movedEntries,
  readQueue,
  removedEntries,
} from './queue';
import { type QueueFilter, STATE_NAMES, TYPE_WIDTHS, countsOf, filtering, shownOf, sorting } from './filter';
import {
  type Collaborator,
  type Edits,
  KEYS,
  type KeyScope,
  type MenuEntry,
  follow,
  pressed,
} from '../../../../../core/client/portal/tool/kit';
import { leading } from '../../../../../core/platform/present';

/* what QueueView shows and what its events do, worked out before it is drawn */
export function useQueueView(page: QueuePage): DrawnQueueView {
  /* what this view wrote last, with the texts the page may still hand before it: the one it had then, and what this
     view wrote in between, which a storage that answers a moment later hands one after the other. It is shown until
     the page hands a text that is none of them */
  const [own, wrote] = useState<{ before: readonly string[]; text: string } | null>(null);
  /* the header shows its title line alone until it is opened (Peter, 2026-12-08) */
  const [unfolded, unfold] = useState(false);
  const text = own?.before.includes(page.text) ? own.text : page.text;
  /* once the page hands what was written, a text from before it is the page's again, as after Undo */
  useEffect(() => {
    if (own && page.text === own.text) {
      wrote(null);
    }
  }, [own, page.text]);
  const queue: Queue = readQueue(text);
  const locked = !!page.locked;
  const [filter, filterWith] = useState<QueueFilter>(page.kept);
  const [kept, keepIn] = useState<ReadonlySet<string>>(new Set());
  const [finding, seek] = useState(false);
  const [typeWidth, widen] = useState<number | null>(page.typeWidth);
  const [selected, select] = useState<readonly string[]>([]);
  const anchor = useRef<string>('');
  /* the entry whose prompt takes the caret once it is drawn */
  const [caret, caretTo] = useState<string>('');
  const [dragged, drag] = useState<readonly number[] | null>(null);
  const [over, overAt] = useState<number | null>(null);
  const list = useRef<HTMLDivElement>(null);
  /* the others, where the queue is shared: drawn again as they come and go, told what this page selects */
  const { together } = page;
  const [, again] = useState(0);
  useEffect(
    () =>
      together?.watch(() => {
        again(times => times + 1);
      }),
    [together],
  );
  const shared = together?.presence() ?? null;
  useEffect(() => {
    if (shared) {
      together?.report({ selection: selected.map(sharedId) });
    }
  }, [selected, !!shared]);
  /* the rows the others have selected, each with the first who has */
  const pickedBy = new Map<string, Collaborator>();
  for (const other of shared?.others ?? []) {
    for (const one of other.selection) {
      if (!pickedBy.has(one)) {
        pickedBy.set(one, other);
      }
    }
  }
  /* where the Type column sorts, the rows are by type and not as the file has them, so they are not moved */
  const ordered = sorting(filter);
  const shown = shownOf(queue, filter, kept);
  const shownKeys = new Set(shown.map(entry => entry.key));
  /* what is selected and shows, in the order of the queue */
  const picked = shown.filter(entry => selected.includes(entry.key));
  const ats = picked.map(entry => entry.at);
  /* the text as it is now, also between a write and the drawing that follows it, which each change is made from */
  const now = useRef(text);
  now.current = text;
  const write = (next: string, label: string): void => {
    const from = now.current;
    if (locked || next === from) {
      return;
    }
    now.current = next;
    wrote(last =>
      last?.before.includes(page.text)
        ? { before: [...last.before, last.text], text: next }
        : { before: [page.text], text: next },
    );
    page.write(next, label, from);
  };
  /* Undo and Redo asked in a field: the page takes back what the field just handed over, or what was done before it.
     What this view wrote is the page's again from now on, as the text the page hands next is the one Undo left, also
     where it never handed the text this view wrote before it */
  const undo = (redo: boolean): void => {
    wrote(null);
    page.undo(redo);
  };
  /* an entry changed in its place: what was selected or kept in sight at a place still is, by the entry there now */
  const writeInPlace = (next: string, label: string): void => {
    const [before, after] = [readQueue(now.current).entries, readQueue(next).entries];
    const moved = (keys: Iterable<string>): string[] =>
      [...keys].flatMap(key => {
        const at = before.find(one => one.key === key)?.at;
        return at === undefined || !after[at] ? [] : [after[at].key];
      });
    write(next, label);
    select(moved(selected));
    if (anchor.current) {
      anchor.current = moved([anchor.current])[0] ?? '';
    }
    if (kept.size) {
      keepIn(new Set(moved(kept)));
    }
  };
  const setFilter = (next: QueueFilter): void => {
    filterWith(next);
    /* what was added while the filter was on shows until it changes */
    keepIn(new Set());
    page.keep(next);
  };
  /* the entries at these places of the text that will be written are selected, and the first takes the caret */
  const pickAt = (next: string, places: readonly number[], focus = false): void => {
    const after = readQueue(next).entries;
    const keys = places.map(at => after[at]?.key).filter((key): key is string => !!key);
    select(keys);
    anchor.current = keys[0] ?? '';
    if (filtering(filter)) {
      keepIn(new Set([...kept, ...keys]));
    }
    if (focus && keys[0]) {
      caretTo(keys[0]);
    }
  };
  /* ---- what is done to entries ---- */
  const add = (before?: number, type = '', prompt = ''): void => {
    if (locked) {
      return;
    }
    const added = addedEntry(now.current, { type, prompt }, before);
    write(added.text, 'Add entry');
    pickAt(added.text, [added.at], true);
  };
  const setState = (on: readonly number[], state: EntryState): void => {
    const next = changedEntries(now.current, on, { state });
    write(next, `Set state to ${STATE_NAMES[state]}`);
    pickAt(next, on);
  };
  const remove = (on: readonly number[]): void => {
    if (locked || !on.length) {
      return;
    }
    write(removedEntries(now.current, on), `Delete ${entries(on.length)}`);
    select([]);
  };
  const move = (on: readonly number[], by: -1 | 1): void => {
    if (locked || ordered || !on.length) {
      return;
    }
    const moved = movedEntries(now.current, on, by);
    write(moved.text, by < 0 ? 'Move up' : 'Move down');
    pickAt(moved.text, moved.ats);
  };
  const copy = async (on: readonly number[], thenProcessing = false): Promise<void> => {
    const copied = copiedText(queue, on);
    const said = on.filter(at => queue.entries[at]?.prompt.trim()).length;
    try {
      await page.clipboard(copied);
    } catch {
      page.failed('The prompts could not be put on the clipboard; no state was changed.');
      return;
    }
    if (thenProcessing && !locked) {
      const next = changedEntries(now.current, on, { state: 'processing' });
      write(next, 'Copy + Set state to Processing');
      pickAt(next, on);
      page.toast(`Copied ${prompts(said)}, now Processing`);
    } else {
      page.toast(`Copied ${prompts(said)}`);
    }
  };
  /* ---- selecting ---- */
  const click = (entry: Entry, event: MouseEvent): void => {
    const keys = shown.map(one => one.key);
    if (event.shiftKey && anchor.current && keys.includes(anchor.current)) {
      const [a, b] = leading(
        [keys.indexOf(anchor.current), keys.indexOf(entry.key)].sort((x, y) => x - y),
        2,
      );
      select(keys.slice(a, b + 1));
      return;
    }
    if (event.ctrlKey || event.metaKey) {
      select(selected.includes(entry.key) ? selected.filter(key => key !== entry.key) : [...selected, entry.key]);
    } else {
      select([entry.key]);
    }
    anchor.current = entry.key;
  };
  /* Collaborate, where the page offers it, at the end of a context menu */
  const collaborateEntry = (): Array<'-' | MenuEntry> => {
    const entry = together?.offer();
    return entry ? ['-', entry] : [];
  };
  /* the context menu of the queue outside its rows: Collaborate, where the page offers it; in a field the browser's own */
  const menuOfQueue = (event: MouseEvent): void => {
    const target = event.target as Element | null;
    if (target?.closest('input,textarea,select,.pq-row')) {
      return;
    }
    const entry = together?.offer();
    if (!entry) {
      return;
    }
    event.preventDefault();
    page.menu([entry], event.clientX, event.clientY);
  };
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
  return {
    page,
    unfolded,
    unfold,
    queue,
    locked,
    filter,
    finding,
    seek,
    typeWidth,
    selected,
    dragged,
    drag,
    over,
    overAt,
    list,
    together,
    shared,
    pickedBy,
    ordered,
    shown,
    shownKeys,
    ats,
    now,
    write,
    undo,
    writeInPlace,
    setFilter,
    pickAt,
    add,
    setState,
    click,
    menuOfQueue,
    menuOf,
    keys,
    typingKeys,
    paste,
    resizeType,
    resetType,
    counts,
  };
}

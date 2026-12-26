import type { Dispatch, StateUpdater } from 'preact/hooks';
import type { Root } from 'mdast';
import type { QueueTab } from './filter';
import { type VNode, h, type RefObject } from 'preact';
import {
  draw,
  type Edits,
  type Item,
  type Tool,
  type ToolHost,
  type MenuEntry,
  type Presence,
  type Doing,
  type Collaborator,
  follow,
  KEYS,
  type KeyScope,
  pressed,
} from '../../../../../core/client/common/tool/kit';
import type { PromptQueueDocument } from '../document';
import {
  filterOf,
  widthOf,
  type QueueFilter,
  sorting,
  shownOf,
  filtering,
  STATE_NAMES,
  TYPE_WIDTHS,
  countsOf,
} from './filter';
import {
  type EntryState,
  type Queue,
  readQueue,
  addedEntry,
  changedEntries,
  removedEntries,
  movedEntries,
  copiedText,
  type Entry,
  STATES,
} from './queue';
import { shortGuidOf } from '../../../../../core/platform/ids';
import { useState, useRef, useLayoutEffect, useMemo, useEffect } from 'preact/hooks';
import { treeOf } from '../../../../base/library-markdown/0.0.1/client/public';

const takes = (host: ToolHost, what: () => Edits): void => {
  try {
    host.shell.edits.takes(what);
  } catch {
    /* a page without an Edit menu, as a shared view is, has the context menu alone */
  }
};

const togetherOf = (host: ToolHost, item: Item): Together => ({
  offer: () => host.collaboration.offer(item),
  presence: () => host.collaboration.presence(item),
  watch: changed => host.collaboration.watch(item, changed),
  report: what => {
    host.collaboration.report(item, what);
  },
  follow: id => {
    host.collaboration.follow(item, id);
  },
});

/* the names the tab and search, and the width of the Type column, of a queue are kept under in this browser */
const LOOK = (id: string): string => `prompt-queue-filter-${id}`;

const WIDTH = (id: string): string => `prompt-queue-type-width-${id}`;

/* the tool, drawn with the components of its template (opened.tsx), which hands them in */
export const viewWith =
  ({ QueueView }: { QueueView: (props: QueuePage) => VNode }): Tool =>
  (area, item, host) => {
    const doc = host.hierarchy.doc<PromptQueueDocument>(item);
    if (doc === undefined) {
      host.shell.waiting(area, item);
      return;
    }
    draw(
      area,
      h(QueueView, {
        key: item.id,
        text: typeof doc === 'string' ? doc : '',
        locked: host.hierarchy.lockedWhy(item) ?? host.hierarchy.unwritable(item),
        write: (text, label, from) => void host.shell.editSeveral(() => [{ item, doc: text, from }], label),
        undo: redo => {
          host.shell.undo(redo);
        },
        menu: host.shell.menu,
        toast: message => {
          host.shell.toast(message);
        },
        failed: message => {
          host.problems.failed(item, message);
        },
        clipboard: text => navigator.clipboard.writeText(text),
        kept: filterOf(host.shell.looked(LOOK(item.id))),
        keep: filter => {
          host.shell.look(
            LOOK(item.id),
            filter.tab !== 'all' || filter.search || filter.sort !== 'none' ? filter : null,
          );
        },
        typeWidth: widthOf(host.shell.looked(WIDTH(item.id))),
        keepTypeWidth: width => {
          host.shell.look(WIDTH(item.id), width);
        },
        edits: what => {
          takes(host, what);
        },
        together: togetherOf(host, item),
      }),
    );
  };

/* what the page hands the view: the text it shows, how it writes and keeps, and what it asks of the page */
export interface QueuePage {
  text: string;
  /* why the queue cannot be changed, or nothing */
  locked: string | null;
  write: (text: string, label: string, from: string) => void;
  /* takes the last change back, or makes it again, as Undo and Redo of the page do */
  undo: (redo: boolean) => void;
  menu: (items: MenuEntry[], x: number, y: number) => void;
  toast: (message: string) => void;
  /* what failed of what was done, listed in the Problems */
  failed: (message: string) => void;
  clipboard: (text: string) => Promise<void>;
  /* the tab and the search as this browser kept them for the queue, and keeping them */
  kept: QueueFilter;
  keep: (filter: QueueFilter) => void;
  /* the width of the Type column as this browser kept it for the queue, or nothing for the width it has at first, and
     keeping it */
  typeWidth: number | null;
  keepTypeWidth: (width: number | null) => void;
  /* says what the Edit menu and its keys do while the queue shows */
  edits: (edits: () => Edits) => void;
  /* the collaboration on the queue, where the page offers one (spec 102) */
  together?: Together;
}

/* what the page offers of a collaboration on the queue: the entry "Collaborate" of its context menu, what the others
   are doing, and telling them what this page does */
export interface Together {
  offer: () => MenuEntry | null;
  presence: () => Presence | null;
  watch: (changed: () => void) => () => void;
  report: (what: Doing) => void;
  follow: (id: string | null) => void;
}

/* the icon, the colour and the name of each state */
export const LOOKS: Record<EntryState, { icon: string; colour: string }> = {
  prepared: { icon: 'clock', colour: 'c-muted' },
  processing: { icon: 'play', colour: 'c-orange' },
  processed: { icon: 'check', colour: 'c-green' },
};

/* What names an entry to the others where the queue is shared: its key, which is read alike from alike texts, made
   into a ShortGuid (src/core/platform/ids.ts). */
export const sharedId = (key: string): string => shortGuidOf(`prompt-queue/${key}`);

export const NOT_MOVED = 'The rows are sorted by type: press Type to put them in the order of the file, then move them';

export const SORTS = { none: '', asc: ' ↑', desc: ' ↓' } as const;

export const prompts = (count: number): string => `${count} ${count === 1 ? 'prompt' : 'prompts'}`;

export const entries = (count: number): string => `${count} ${count === 1 ? 'entry' : 'entries'}`;

/* a text area as high as the lines it holds */
export const grown = (area: HTMLTextAreaElement | null): void => {
  if (!area) {
    return;
  }
  area.style.height = 'auto';
  area.style.height = `${area.scrollHeight + 2}px`;
};

/* Undo or Redo asked in a field: Ctrl+Z, Ctrl+Y and Ctrl+Shift+Z, as the page has them, and the browser's own history
   steps. The answer is whether it is Redo, or nothing where it is neither. */
export const historyKey = (event: KeyboardEvent): boolean | undefined => {
  if (event.altKey || !(event.ctrlKey || event.metaKey)) {
    return undefined;
  }
  const key = event.key.toLowerCase();
  return key === 'y' || (key === 'z' && event.shiftKey) ? true : key === 'z' ? false : undefined;
};

export const historyStep = (event: InputEvent): boolean | undefined =>
  event.inputType === 'historyRedo' ? true : event.inputType === 'historyUndo' ? false : undefined;

/* whether a key was pressed while text is typed, where it belongs to the typing */
export const typing = (target: EventTarget | null): boolean =>
  target instanceof HTMLInputElement ||
  target instanceof HTMLTextAreaElement ||
  target instanceof HTMLSelectElement ||
  (target instanceof HTMLElement && target.isContentEditable);

/* the menu under a button */
export const under = (page: QueuePage, button: HTMLElement, items: MenuEntry[]): void => {
  const box = button.getBoundingClientRect();
  page.menu(items, box.left, box.bottom + 3);
};

/* what Typed is drawn with (useTyped) */
export interface DrawnTyped {
  draft: string | null;
  typeIn: Dispatch<StateUpdater<string | null>>;
  done: (to: string) => void;
  steps: { onKeyDown: (event: KeyboardEvent) => void; onBeforeInput: (event: InputEvent) => void };
  value: string;
  many: boolean | undefined;
  field: RefObject<HTMLTextAreaElement | null> | undefined;
  rest: {
    class: string;
    readOnly: boolean;
    placeholder?: string;
    'aria-label'?: string;
    'data-field'?: string;
    rows?: number;
  };
}

/* what Typed shows and what its events do, worked out before it is drawn */
export function useTyped({
  value,
  many,
  commit,
  undo,
  field,
  ...rest
}: {
  value: string;
  many?: boolean;
  commit: (to: string) => void;
  undo: (redo: boolean) => void;
  /* where the field of several lines is kept, for who puts the caret in it */
  field?: RefObject<HTMLTextAreaElement | null>;
  class: string;
  readOnly: boolean;
  placeholder?: string;
  'aria-label'?: string;
  'data-field'?: string;
  rows?: number;
}): DrawnTyped {
  const [draft, typeIn] = useState<string | null>(null);
  const done = (to: string): void => {
    typeIn(null);
    if (to !== value) {
      commit(to);
    }
  };
  const step = (event: Event, redo: boolean | undefined): void => {
    if (redo === undefined) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    if (rest.readOnly) {
      return;
    }
    done((event.currentTarget as HTMLInputElement | HTMLTextAreaElement).value);
    undo(redo);
  };
  const steps = {
    onKeyDown: (event: KeyboardEvent): void => {
      step(event, historyKey(event));
    },
    onBeforeInput: (event: InputEvent): void => {
      step(event, historyStep(event));
    },
  };
  return { draft, typeIn, done, steps, value, many, field, rest };
}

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
      const [a, b] = [keys.indexOf(anchor.current), keys.indexOf(entry.key)].sort((x, y) => x - y);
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

/* What the page of a prompt queue keeps, and the operations on its prompts. */
import { type Dispatch, type StateUpdater, useEffect, useRef, useState } from 'preact/hooks';
import {
  type Entry,
  type EntryState,
  type Queue,
  addedEntry,
  changedEntries,
  copiedText,
  movedEntries,
  readQueue,
  removedEntries,
} from '../queue';
import { type QueueFilter, STATE_NAMES, filtering, shownOf, sorting } from '../filter';
import { type QueuePage, type Together, entries, prompts, sharedId } from '../opened';
import type { Collaborator, MenuEntry, Presence } from '../../../../../../core/client/portal/tool/kit';
import { leading } from '../../../../../../core/platform/present';
import type { RefObject } from 'preact';

/** What the other parts of the page take from here. */
export interface QueueState {
  readonly selected: readonly string[];
  readonly picked: Entry[];
  readonly ats: number[];
  readonly select: Dispatch<StateUpdater<readonly string[]>>;
  readonly anchor: RefObject<string>;
  readonly copy: (on: readonly number[], thenProcessing?: boolean) => Promise<void>;
  readonly setState: (on: readonly number[], state: EntryState) => void;
  readonly add: (before?: number, type?: string, prompt?: string) => void;
  readonly queue: Queue;
  readonly ordered: boolean;
  readonly move: (on: readonly number[], by: -1 | 1) => void;
  readonly remove: (on: readonly number[]) => void;
  readonly collaborateEntry: () => Array<'-' | MenuEntry>;
  readonly shown: Entry[];
  readonly caret: string;
  readonly list: RefObject<HTMLDivElement | null>;
  readonly caretTo: Dispatch<StateUpdater<string>>;
  readonly locked: boolean;
  readonly widen: Dispatch<StateUpdater<number | null>>;
  readonly unfolded: boolean;
  readonly unfold: Dispatch<StateUpdater<boolean>>;
  readonly filter: QueueFilter;
  readonly finding: boolean;
  readonly seek: Dispatch<StateUpdater<boolean>>;
  readonly typeWidth: number | null;
  readonly dragged: readonly number[] | null;
  readonly drag: Dispatch<StateUpdater<readonly number[] | null>>;
  readonly over: number | null;
  readonly overAt: Dispatch<StateUpdater<number | null>>;
  readonly together: Together | undefined;
  readonly shared: Presence | null;
  readonly pickedBy: Map<string, Collaborator>;
  readonly shownKeys: Set<string>;
  readonly now: RefObject<string>;
  readonly write: (next: string, label: string) => void;
  readonly undo: (redo: boolean) => void;
  readonly writeInPlace: (next: string, label: string) => void;
  readonly setFilter: (next: QueueFilter) => void;
  readonly pickAt: (next: string, places: readonly number[], focus?: boolean) => void;
  readonly click: (entry: Entry, event: MouseEvent) => void;
  readonly menuOfQueue: (event: MouseEvent) => void;
}

/** What the page of a prompt queue keeps, and the operations on its prompts. */
export function useQueueState(page: QueuePage): QueueState {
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
  return {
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
    unfolded,
    unfold,
    filter,
    finding,
    seek,
    typeWidth,
    dragged,
    drag,
    over,
    overAt,
    together,
    shared,
    pickedBy,
    shownKeys,
    now,
    write,
    undo,
    writeInPlace,
    setFilter,
    pickAt,
    click,
    menuOfQueue,
  };
}

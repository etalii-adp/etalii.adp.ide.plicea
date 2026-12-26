/* What the template rows.tsx works out without markup: its types, its constants and its helpers. The template
   holds only what is drawn. */
import type { Dispatch, StateUpdater } from 'preact/hooks';
import type { RefObject } from 'preact';
import type { ThreadState, Thread } from '../format/read';
import type { ToolHost, Item, MenuEntry } from '../../../../../core/client/common/tool/kit';
import { pageOf } from './links';
import { type Reading, forgetKept } from './live';
import { useState, useRef, useMemo } from 'preact/hooks';

export const STATES: Readonly<Record<ThreadState, string>> = {
  running: 'At work',
  idle: 'Waiting',
  ended: 'Ended',
  unknown: 'Unknown',
};

/* the height of a row, and how many rows beyond those in sight are drawn either side */
export const ROW = 34;

const AROUND = 8;

/** When something happened, as a person reads it: the time today, else the date. */
export function whenOf(at: string | undefined, now = new Date()): string {
  if (!at) {
    return '';
  }
  const when = new Date(at);
  if (Number.isNaN(when.getTime())) {
    return '';
  }
  return when.toDateString() === now.toDateString()
    ? when.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
    : when.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

/** The threads a search and a state leave, newest first. */
export function threadsShown(threads: readonly Thread[], search: string, state: ThreadState | ''): Thread[] {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  return threads
    .filter(one => (!state || one.state === state) && words.every(word => one.title.toLowerCase().includes(word)))
    .sort((one, other) => (other.updated ?? '').localeCompare(one.updated ?? ''));
}

/** The rows drawn of a list scrolled to `top` in a height: those in sight and a few either side. */
export function rowsDrawn(count: number, top: number, height: number): { first: number; last: number } {
  const first = Math.max(0, Math.floor(top / ROW) - AROUND);
  const last = Math.min(count, Math.ceil((top + height) / ROW) + AROUND);
  return { first, last };
}

/** The context menu of a thread: no entry ends in an ellipsis. */
export function threadMenu(host: ToolHost, item: Item, reading: Reading, thread: Thread): MenuEntry[] {
  const page = pageOf(thread);
  return [
    {
      label: 'Open in Claude',
      icon: 'globe',
      disabled: page ? false : 'This source has no page of the thread to open',
      action: () => page && window.open(page, '_blank', 'noopener'),
    },
    '-',
    { label: 'Forget Kept Data', icon: 'trash', action: () => void forgetKept(host, item, reading) },
  ];
}

/* what ThreadRows is drawn with (useThreadRows) */
export interface DrawnThreadRows {
  search: string;
  setSearch: Dispatch<StateUpdater<string>>;
  finding: boolean;
  setFinding: Dispatch<StateUpdater<boolean>>;
  state: '' | 'unknown' | 'ended' | 'running' | 'idle';
  setState: Dispatch<StateUpdater<'' | 'unknown' | 'ended' | 'running' | 'idle'>>;
  setTop: Dispatch<StateUpdater<number>>;
  height: number;
  setHeight: Dispatch<StateUpdater<number>>;
  list: RefObject<HTMLDivElement | null>;
  shown: Thread[];
  first: number;
  last: number;
  host: ToolHost;
  item: Item;
  reading: Reading;
}

/* what ThreadRows shows and what its events do, worked out before it is drawn */
export function useThreadRows({
  host,
  item,
  reading,
}: {
  host: ToolHost;
  item: Item;
  reading: Reading;
}): DrawnThreadRows {
  const [search, setSearch] = useState('');
  const [finding, setFinding] = useState(false);
  const [state, setState] = useState<ThreadState | ''>('');
  const [top, setTop] = useState(0);
  const [height, setHeight] = useState(600);
  const list = useRef<HTMLDivElement>(null);
  const shown = useMemo(() => threadsShown(reading.threads, search, state), [reading.threads, search, state]);
  const { first, last } = rowsDrawn(shown.length, top, height);
  return {
    search,
    setSearch,
    finding,
    setFinding,
    state,
    setState,
    setTop,
    height,
    setHeight,
    list,
    shown,
    first,
    last,
    host,
    item,
    reading,
  };
}

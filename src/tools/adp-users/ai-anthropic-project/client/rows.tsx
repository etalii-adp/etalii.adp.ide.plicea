/* The threads of a Claude project, as the viewer lists them (etalii.adp spec 119, FR-014, FR-017, FR-018): newest
   first, each with its title, its state and when it last changed; narrowed by a search of their titles and by their
   state; and drawn in parts, rows of one height, so that a project of hundreds of threads scrolls at once. A thread's
   context menu opens it in Claude where its source has an address for it, and forgets what was kept. */
import type { VNode } from 'preact';
import { useMemo, useRef, useState } from 'preact/hooks';
import type { Item, MenuEntry, ToolHost } from '../../../../core/client/common/tool/kit';
import { FindBox } from '../../library-filter-bar/client/public';
import type { Thread, ThreadState } from '../format/read';
import { chooseThread, forgetKept, type Reading } from './live';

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
  if (!at) return '';
  const when = new Date(at);
  if (Number.isNaN(when.getTime())) return '';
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
  return [
    {
      label: 'Open in Claude',
      icon: 'globe',
      disabled: thread.href ? false : 'This source has no page of the thread to open',
      action: () => thread.href && window.open(thread.href, '_blank', 'noopener'),
    },
    '-',
    { label: 'Forget Kept Data', icon: 'trash', action: () => void forgetKept(host, item, reading) },
  ];
}

export const ThreadRows = ({ host, item, reading }: { host: ToolHost; item: Item; reading: Reading }): VNode => {
  const [search, setSearch] = useState('');
  const [finding, setFinding] = useState(false);
  const [state, setState] = useState<ThreadState | ''>('');
  const [top, setTop] = useState(0);
  const [height, setHeight] = useState(600);
  const list = useRef<HTMLDivElement>(null);
  const shown = useMemo(() => threadsShown(reading.threads, search, state), [reading.threads, search, state]);
  const { first, last } = rowsDrawn(shown.length, top, height);
  return (
    <div class="cp-list">
      <div class="cp-list-bar">
        <span class="cp-count">
          {shown.length === reading.threads.length
            ? `${reading.threads.length} ${reading.threads.length === 1 ? 'thread' : 'threads'}`
            : `${shown.length} of ${reading.threads.length}`}
        </span>
        <select
          class="in cp-state-filter"
          aria-label="State"
          value={state}
          onChange={event => setState(event.currentTarget.value as ThreadState | '')}
        >
          <option value="">Every state</option>
          {(Object.keys(STATES) as ThreadState[]).map(one => (
            <option key={one} value={one}>
              {STATES[one]}
            </option>
          ))}
        </select>
        <FindBox
          id="cp-find"
          title="Search threads"
          search={search}
          finding={finding}
          find={setSearch}
          seek={setFinding}
        />
      </div>
      <div
        class="cp-threads"
        role="listbox"
        aria-label="Threads"
        ref={list}
        onScroll={event => {
          setTop(event.currentTarget.scrollTop);
          setHeight(event.currentTarget.clientHeight || height);
        }}
      >
        <div class="cp-rows" style={{ height: `${shown.length * ROW}px` }}>
          {shown.slice(first, last).map((one, at) => (
            <div
              key={one.id}
              role="option"
              aria-selected={one.id === reading.chosen}
              class={
                'cp-thread' + (one.id === reading.chosen ? ' on' : '') + (reading.changed.has(one.id) ? ' changed' : '')
              }
              style={{ top: `${(first + at) * ROW}px` }}
              data-thread={one.id}
              title={one.title}
              onClick={() => chooseThread(host, item, reading, one.id)}
              onContextMenu={event => {
                event.preventDefault();
                host.shell.menu(threadMenu(host, item, reading, one), event.clientX, event.clientY);
              }}
            >
              <span class={'cp-dot ' + one.state} title={STATES[one.state]} />
              <span class="cp-thread-title">{one.title}</span>
              <span class="cp-at">{whenOf(one.updated)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

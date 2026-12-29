/* What of a prompt queue its Designer view shows (etalii.adp spec 111, FR-035 to FR-037): the tab of the header, All or
   the entries of one state (Prepared, Processing, Processed), and a search of the type and the prompt, ignoring case
   (Peter, 2026-12-12: the tabs take the place of the filter's conditions). It is a person's view of the queue: it is
   never written into the file, and the page keeps it in the browser by the queue's item. */
import type { Entry, EntryState, Queue } from '../format/queue';

export type QueueTab = 'all' | EntryState;
/* how the Type column orders the rows: as the file has them, or by type, up or down */
export type QueueSort = 'none' | 'asc' | 'desc';
export interface QueueFilter {
  readonly tab: QueueTab;
  readonly search: string;
  readonly sort: QueueSort;
}
export const NO_FILTER: QueueFilter = { tab: 'all', search: '', sort: 'none' };
/* what a press on the Type header does: ascending, then descending, then the order of the file again */
export const NEXT_SORT: Record<QueueSort, QueueSort> = { none: 'asc', asc: 'desc', desc: 'none' };

export const STATE_NAMES: Record<EntryState, string> = {
  prepared: 'Prepared',
  processing: 'Processing',
  processed: 'Processed',
};
/* the tabs of the header, in their order, and what each is called */
export const TABS: readonly QueueTab[] = ['all', 'prepared', 'processing', 'processed'];
export const TAB_NAMES: Record<QueueTab, string> = { all: 'All', ...STATE_NAMES };

/* whether an entry is in a tab */
export const inTab = (tab: QueueTab, entry: Entry): boolean => tab === 'all' || entry.state === tab;

/* whether an entry is kept by a filter: its tab and its search */
export function keeps(filter: QueueFilter, entry: Entry): boolean {
  const find = filter.search.trim().toLowerCase();
  return (
    inTab(filter.tab, entry) &&
    (!find || entry.type.toLowerCase().includes(find) || entry.prompt.toLowerCase().includes(find))
  );
}

/* how many entries each tab holds */
export const countsOf = (queue: Queue): Record<QueueTab, number> => {
  const counts: Record<QueueTab, number> = { all: 0, prepared: 0, processing: 0, processed: 0 };
  for (const entry of queue.entries) {
    counts.all++;
    counts[entry.state]++;
  }
  return counts;
};

/* Entries by their type, ignoring case and reading numbers as numbers; entries with no type come last whichever way it
   goes, and entries of one type stay in the order of the file (the sort of an array is stable). */
export function sortedByType(entries: readonly Entry[], sort: QueueSort): Entry[] {
  if (sort === 'none') {
    return [...entries];
  }
  const sign = sort === 'asc' ? 1 : -1;
  return [...entries].sort((a, b) => {
    const [x, y] = [a.type.trim(), b.type.trim()];
    if (!x || !y) {
      return x === y ? 0 : x ? -1 : 1;
    }
    return sign * x.localeCompare(y, undefined, { sensitivity: 'base', numeric: true });
  });
}

/* the entries that show: those the filter keeps, and those added while it is on (`kept`, by their keys), which stay in
   sight until it changes (FR-036), in the order of the queue or, where the Type column sorts, by type */
export const shownOf = (queue: Queue, filter: QueueFilter, kept: ReadonlySet<string> = new Set()): Entry[] =>
  sortedByType(
    queue.entries.filter(entry => kept.has(entry.key) || keeps(filter, entry)),
    filter.sort,
  );

/* whether the Type column sorts the rows */
export const sorting = (filter: QueueFilter): boolean => filter.sort !== 'none';

/* whether a filter leaves anything out */
export const filtering = (filter: QueueFilter): boolean => filter.tab !== 'all' || !!filter.search.trim();

/* A filter as the browser kept it, read again; whatever is not a filter is none. A filter kept before the tabs, with
   conditions, keeps its search and shows All. */
export function filterOf(kept: unknown): QueueFilter {
  if (!kept || typeof kept !== 'object') {
    return NO_FILTER;
  }
  const { tab, search, sort } = kept as Record<string, unknown>;
  return {
    tab: TABS.includes(tab as QueueTab) ? (tab as QueueTab) : 'all',
    search: typeof search === 'string' ? search : '',
    sort: sort === 'asc' || sort === 'desc' ? sort : 'none',
  };
}

/* the widths the Type column may be given by dragging its border, in pixels */
export const TYPE_WIDTHS = { least: 60, most: 600 } as const;
/* a width of the Type column as the browser kept it, read again; whatever is not a width is none */
export const widthOf = (kept: unknown): number | null =>
  typeof kept === 'number' && Number.isFinite(kept)
    ? Math.round(Math.min(TYPE_WIDTHS.most, Math.max(TYPE_WIDTHS.least, kept)))
    : null;

/* What of a prompt queue its Designer view shows (etalii.adp spec 111, FR-035 to FR-037): the tab of the header, All or
   the entries of one state (Prepared, Processing, Processed), and a search of the type and the prompt, ignoring case
   (Peter, 2026-12-12: the tabs take the place of the filter's conditions). It is a person's view of the queue: it is
   never written into the file, and the page keeps it in the browser by the queue's item. */
import type { Entry, EntryState, Queue } from './queue';

export type QueueTab = 'all' | EntryState;
export interface QueueFilter {
  readonly tab: QueueTab;
  readonly search: string;
}
export const NO_FILTER: QueueFilter = { tab: 'all', search: '' };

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

/* the entries that show, in the order of the queue: those the filter keeps, and those added while it is on (`kept`,
   by their keys), which stay in sight until it changes (FR-036) */
export const shownOf = (queue: Queue, filter: QueueFilter, kept: ReadonlySet<string> = new Set()): Entry[] =>
  queue.entries.filter(entry => kept.has(entry.key) || keeps(filter, entry));

/* whether a filter leaves anything out */
export const filtering = (filter: QueueFilter): boolean => filter.tab !== 'all' || !!filter.search.trim();

/* A filter as the browser kept it, read again; whatever is not a filter is none. A filter kept before the tabs, with
   conditions, keeps its search and shows All. */
export function filterOf(kept: unknown): QueueFilter {
  if (!kept || typeof kept !== 'object') return NO_FILTER;
  const { tab, search } = kept as Record<string, unknown>;
  return {
    tab: TABS.includes(tab as QueueTab) ? (tab as QueueTab) : 'all',
    search: typeof search === 'string' ? search : '',
  };
}

/* the widths the Type column may be given by dragging its border, in pixels */
export const TYPE_WIDTHS = { least: 60, most: 600 } as const;
/* a width of the Type column as the browser kept it, read again; whatever is not a width is none */
export const widthOf = (kept: unknown): number | null =>
  typeof kept === 'number' && Number.isFinite(kept)
    ? Math.round(Math.min(TYPE_WIDTHS.most, Math.max(TYPE_WIDTHS.least, kept)))
    : null;

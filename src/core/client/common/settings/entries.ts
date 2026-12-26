/* What the template entries.tsx works out without markup: its types, its constants and its helpers. The template
   holds only what is drawn. */
import type { EntryColumn } from '../../contract/types';
import { newShortGuid } from '../../../platform/ids';
import { present } from '../../../platform/present';

/* what the list reads of its setting's row (dialog.tsx, SettingRow), and what it changes through */
export interface EntriesRow {
  readonly key: string;
  readonly label: string;
  readonly value: string | boolean;
  readonly locked?: string;
  readonly columns?: readonly EntryColumn[];
  readonly secretsAs?: string;
  readonly secretsSet?: readonly string[];
  readonly secretsLocked?: string;
}

export interface EntriesActions {
  readonly change: (key: string, value: string | boolean | undefined) => void;
}

/* one entry, as the list keeps it */
export type Entry = Readonly<Record<string, string>> & { readonly id: string };

/** The entries a kept text lists, each with an id of letters and digits; a text that is no list holds none. */
export function entriesIn(value: string | boolean): Entry[] {
  if (typeof value !== 'string' || !value) {
    return [];
  }
  let read: unknown;
  try {
    read = JSON.parse(value);
  } catch {
    return [];
  }
  if (!Array.isArray(read)) {
    return [];
  }
  return read.flatMap((one: unknown): Entry[] => {
    if (!one || typeof one !== 'object') {
      return [];
    }
    const fields = Object.fromEntries(
      Object.entries(one as Record<string, unknown>).filter(
        (field): field is [string, string] => typeof field[1] === 'string',
      ),
    );
    return typeof fields.id === 'string' && /^[A-Za-z0-9]+$/.test(fields.id) ? [fields as Entry] : [];
  });
}

/** The ids of the entries a kept text lists. */
export const entryIdsIn = (value: string | boolean): string[] => entriesIn(value).map(one => one.id);

/* a new id: a ShortGuid, letters and digits as a secret's key takes them */
export const newId = (): string => newShortGuid();

/* what a secret of an entry is kept by */
export const secretKey = (row: EntriesRow, column: string, id: string): string =>
  `${row.secretsAs ?? ''}${column}_${id}`;

/* what Entries is drawn with (useEntries) */
export interface DrawnEntries {
  row: EntriesRow;
  on: EntriesActions;
  entries: Entry[];
  columns: readonly EntryColumn[];
  locked: boolean;
  heldOf: (entry: Entry, column: EntryColumn) => string;
  nextOf: (at: number, by: 1 | -1) => number | undefined;
  set: (at: number, column: string, value: string) => void;
  move: (at: number, by: 1 | -1) => void;
  remove: (at: number) => void;
  template: string;
}

/* what Entries shows and what its events do, worked out before it is drawn */
export function useEntries({ row, on, off }: { row: EntriesRow; on: EntriesActions; off: boolean }): DrawnEntries {
  const entries = entriesIn(row.value);
  const columns = row.columns ?? [];
  const locked = off || !!row.locked;
  const keep = (next: readonly Entry[]) => {
    on.change(row.key, JSON.stringify(next));
  };
  /* what an entry holds of a column: of a choice its first where it says none */
  const heldOf = (entry: Entry, column: EntryColumn): string => entry[column.key] ?? column.options?.[0]?.[0] ?? '';
  /* where an entry goes that is moved up (-1) or down (1): the place of the next one its order counts among, or none */
  const orders = columns.find(column => column.orders);
  const nextOf = (at: number, by: -1 | 1): number | undefined => {
    const own = present(entries[at], 'entries[at]');
    for (let to = at + by; to >= 0 && to < entries.length; to += by) {
      if (!orders || heldOf(present(entries[to], 'entries[to]'), orders) === heldOf(own, orders)) {
        return to;
      }
    }
    return undefined;
  };
  const move = (at: number, by: -1 | 1) => {
    const to = nextOf(at, by);
    if (to === undefined) {
      return;
    }
    const next = [...entries];
    next[at] = present(entries[to], 'entries[to]');
    next[to] = present(entries[at], 'entries[at]');
    keep(next);
  };
  const set = (at: number, column: string, value: string) => {
    keep(entries.map((one, index) => (index === at ? { ...one, [column]: value } : one)));
  };
  const remove = (at: number) => {
    const gone = present(entries[at], 'entries[at]');
    for (const column of columns) {
      if (column.kind === 'secret' && row.secretsSet?.includes(secretKey(row, column.key, gone.id))) {
        on.change(secretKey(row, column.key, gone.id), undefined);
      }
    }
    keep(entries.filter((_, index) => index !== at));
  };
  /* the number, a field for each column, the first one that is typed in the widest, and the three buttons */
  const widest = columns.findIndex(column => column.kind === 'text');
  const template = `18px ${columns.map((_, at) => (at === widest ? 'minmax(0, 4fr)' : 'minmax(0, 1.6fr)')).join(' ')} 22px 22px 22px`;
  return { row, on, entries, columns, locked, heldOf, nextOf, set, move, remove, template };
}

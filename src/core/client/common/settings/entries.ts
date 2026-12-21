/* What the template entries.tsx works out without markup: its types, its constants and its helpers. The template
   holds only what is drawn. */
import type { EntryColumn } from '../tool/types';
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

/* what Entries shows and what its events do, worked out before it is drawn */
export function useEntries({ row, on, off }: { row: EntriesRow; on: EntriesActions; off: boolean }) {
  const entries = entriesIn(row.value);
  const columns = row.columns ?? [];
  const locked = off || !!row.locked;
  const keep = (next: readonly Entry[]) => {
    on.change(row.key, JSON.stringify(next));
  };
  const move = (at: number, by: number) => {
    const next = [...entries];
    const [one] = next.splice(at, 1);
    next.splice(at + by, 0, present(one, 'one'));
    keep(next);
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
  /* the number, a field for each column, the first one the widest, and the three buttons */
  const template = `18px ${columns.map((_, at) => (at === 0 ? 'minmax(0, 4fr)' : 'minmax(0, 1.6fr)')).join(' ')} 22px 22px 22px`;
  return { row, on, entries, columns, locked, keep, move, remove, template };
}

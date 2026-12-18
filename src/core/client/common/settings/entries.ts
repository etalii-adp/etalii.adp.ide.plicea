/* What the template entries.tsx works out without markup: its types, its constants and its helpers. The template
   holds only what is drawn. */
import type { EntryColumn } from '../tool/types';
import { newShortGuid } from '../../../platform/ids';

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
  if (typeof value !== 'string' || !value) return [];
  let read: unknown;
  try {
    read = JSON.parse(value);
  } catch {
    return [];
  }
  if (!Array.isArray(read)) return [];
  return read.flatMap((one: unknown): Entry[] => {
    if (!one || typeof one !== 'object') return [];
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

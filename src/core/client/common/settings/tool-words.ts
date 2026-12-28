/* The words a tool's row of Settings > Tools is found by in its Structured view (structured.ts), and by the dialog's own
   field while that view is chosen (dialog.ts). */
import { PURPOSES } from '../../../platform/kind';
import { found } from './search';

/* what a tool's row is found by: what the tool says of itself (ToolDiscovery), what its kind is (a diagram, a designer or an
   editor), the ending of its files, and its icon with the class that colours it */
export interface FoundBy {
  readonly purpose: string;
  readonly about: string;
  readonly keywords: readonly string[];
  readonly word?: string;
  readonly ending?: string;
  readonly icon?: string;
  readonly colour?: string;
}

/* what of a row its words are taken from */
interface ToolRow {
  readonly label: string;
  readonly foundBy?: FoundBy;
  readonly tag?: { readonly name: string } | undefined;
  readonly panel?: ReadonlyArray<{ readonly label: string }>;
}

/* the group of the tools that do not say what they are for, or say something Plicea does not know */
export const OTHER = { id: 'other', name: 'Other tools', about: 'Tools that do not say what they are for.' };

export const groupOf = (row: ToolRow): string => {
  const purpose = row.foundBy?.purpose ?? '';
  return Object.hasOwn(PURPOSES, purpose) ? purpose : OTHER.id;
};

/* the words of a tool's row, those that say most of it first: its name, its keywords with its kind and its files, and the
   sentence it says with its tag (as "showcase") and the names of its settings and of its group */
export const wordsBy = (row: ToolRow): ReadonlyArray<readonly string[]> => {
  const by = row.foundBy;
  const group = Object.entries(PURPOSES).find(([id]) => id === groupOf(row))?.[1].name;
  return [
    [row.label],
    [...(by?.keywords ?? []), ...(by?.word ? [by.word] : []), ...(by?.ending ? [by.ending] : [])],
    [
      ...(by?.about ? [by.about] : []),
      ...(row.tag ? [row.tag.name] : []),
      ...(row.panel ?? []).map(one => one.label),
      ...(group ? [group] : []),
    ],
  ];
};

/* whether a tool's row is found by what is typed: every word that is typed is part of one of its own */
export const toolFound = (sought: string, row: ToolRow): boolean => found(sought, wordsBy(row).flat());

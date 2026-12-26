/* What the template structured.tsx works out without markup: the tools of Settings > Tools in its Structured view (the
   feature "Tools view", Peter, 2026-12-22), grouped by what a person wants to do, and found by what they are for as well as
   by what they are called. The rows are those of the Standard view: only how they are found differs. */
import type { Dispatch, StateUpdater } from 'preact/hooks';
import { useState } from 'preact/hooks';
import { PURPOSES } from '../../../platform/kind';
import type { SettingRow } from './use-fetch';
import { found, wordsOf } from './search';
import { groupOf, OTHER, toolFound, wordsBy, type FoundBy } from './tool-words';

export interface ToolGroup {
  readonly id: string;
  readonly name: string;
  readonly about: string;
  readonly rows: readonly SettingRow[];
  /* how many of its tools are used */
  readonly on: number;
}

/* the filters over the groups: the kinds of tools, of which a tool has to be one where any is chosen, and what a tool has
   to have beside that */
export const KIND_FILTERS = [
  ['Diagram', 'Diagrams'],
  ['Designer', 'Designers'],
  ['Editor', 'Editors'],
] as const;
export const OTHER_FILTERS = [
  ['settings', 'With settings'],
  ['off', 'Switched off'],
] as const;

/* the libraries come last: nobody looks for one by what they want to do */
const LAST = 'parts';

/* how well a found row fits what is typed, the lowest first: for each word, where the first of its own words is */
function fit(sought: string, row: SettingRow): number {
  const by = wordsBy(row);
  return wordsOf(sought).reduce((sum, word) => {
    const at = by.findIndex(words => found(word, words));
    return sum + (at < 0 ? by.length : at);
  }, 0);
}

function kept(row: SettingRow, filters: ReadonlySet<string>): boolean {
  const kinds = KIND_FILTERS.filter(([kind]) => filters.has(kind));
  return (
    (!kinds.length || kinds.some(([kind]) => row.foundBy?.word === kind)) &&
    (!filters.has('settings') || !!row.panel?.length) &&
    (!filters.has('off') || row.value !== true)
  );
}

/** The groups that hold a tool that is found and kept, in the order of the purposes; in each the tools that fit what is
    typed best first, and else by their names, as the rows come. */
export function toolGroups(
  rows: readonly SettingRow[],
  sought: string,
  filters: ReadonlySet<string> = new Set(),
): ToolGroup[] {
  const shown = rows.filter(row => (!wordsOf(sought).length || toolFound(sought, row)) && kept(row, filters));
  const purposes = Object.entries(PURPOSES).map(([id, { name, about }]) => ({ id, name, about }));
  return [...purposes.filter(one => one.id !== LAST), OTHER, ...purposes.filter(one => one.id === LAST)].flatMap(
    group => {
      const own = shown.filter(row => groupOf(row) === group.id);
      if (!own.length) {
        return [];
      }
      return [
        {
          ...group,
          rows: own
            .map(row => ({ row, fit: fit(sought, row) }))
            .sort((one, other) => one.fit - other.fit)
            .map(one => one.row),
          on: own.filter(row => row.value === true).length,
        },
      ];
    },
  );
}

/* how many tools a folded group names before it says how many more it holds */
const NAMED = 5;
/** What a folded group says of its tools: the names of the first, and how many more there are. */
export function namesOf(rows: readonly SettingRow[]): string {
  const names = rows.slice(0, NAMED).map(row => row.label);
  const more = rows.length - names.length;
  return names.join(', ') + (more ? ` and ${String(more)} more` : '');
}

/* the small words under a tool's name: what it is, the ending of its files and its keywords, each marked where it is what
   was typed */
export function chipsOf(by: FoundBy, sought: string): ReadonlyArray<{ word: string; hit: boolean }> {
  const typed = wordsOf(sought);
  /* a keyword that is the ending of its files again is said once */
  const keywords = by.keywords.filter(word => `.${word.toLowerCase()}` !== by.ending?.toLowerCase());
  return [...(by.word ? [by.word] : []), ...(by.ending ? [by.ending] : []), ...keywords].map(word => ({
    word,
    hit: typed.some(part => word.toLowerCase().includes(part)),
  }));
}

/* what StructuredTools is drawn with (useStructuredTools) */
export interface DrawnStructuredTools {
  sought: string;
  seek: Dispatch<StateUpdater<string>>;
  groups: ToolGroup[];
  narrowed: boolean;
  others: SettingRow[];
  count: number;
  chosen: (filter: string) => boolean;
  filter: (filter: string) => void;
  isOpen: (group: string) => boolean;
  toggle: (group: string) => void;
  clear: () => void;
}

/* what StructuredTools shows and what its events do, worked out before it is drawn */
export function useStructuredTools({ rows }: { rows: readonly SettingRow[] }): DrawnStructuredTools {
  const [sought, seek] = useState('');
  const [filters, setFilters] = useState<ReadonlySet<string>>(new Set());
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  const turned = (set: ReadonlySet<string>, one: string): ReadonlySet<string> => {
    const next = new Set(set);
    if (!next.delete(one)) {
      next.add(one);
    }
    return next;
  };
  const tools = rows.filter(row => row.foundBy);
  const groups = toolGroups(tools, sought, filters);
  /* while something is typed or a filter is chosen, every group with a tool it finds is open */
  const narrowed = wordsOf(sought).length > 0 || filters.size > 0;
  return {
    sought,
    seek,
    groups,
    narrowed,
    /* the rows that are no tool's, as the tool locations */
    others: rows.filter(row => !row.foundBy),
    count: groups.reduce((sum, group) => sum + group.rows.length, 0),
    chosen: (filter: string) => filters.has(filter),
    filter: (filter: string) => {
      setFilters(now => turned(now, filter));
    },
    isOpen: (group: string) => narrowed || opened.has(group),
    toggle: (group: string) => {
      setOpened(now => turned(now, group));
    },
    clear: () => {
      seek('');
      setFilters(new Set());
    },
  };
}

/* What the template structured.tsx works out without markup: the tools of Settings > Tools in its Structured view (the
   feature "Tools view", Peter, 2026-12-22), in a category for each thing a person wants to do, a page each below Tools
   (Peter, 2026-12-26), and found by what they are for as well as by what they are called. The rows are those of the Standard view: only how they are found differs. */
import type { Dispatch, StateUpdater } from 'preact/hooks';
import { useState } from 'preact/hooks';
import { PURPOSES } from '../../../platform/kind';
import type { SettingRow, ToolGroup } from './use-fetch';
import { found, wordsOf } from './search';
import { groupOf, OTHER, toolFound, wordsBy, type FoundBy } from './tool-words';

/* the filters over the tools of a category: the kinds of tools, of which a tool has to be one where any is chosen, and what a tool has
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

/** The categories of Settings > Tools, each with its tools: a page of its own below Tools in the Structured view. They are
    made of the purposes the tools say (PURPOSES), so a purpose that is added there has its page as soon as a tool says
    it, and a category without a tool has none. */
export const categoriesOf = (rows: readonly SettingRow[]): ToolGroup[] =>
  toolGroups(
    rows.filter(row => row.foundBy),
    '',
  );

/* what CategoryTools is drawn with (useCategoryTools) */
export interface DrawnCategoryTools {
  sought: string;
  seek: Dispatch<StateUpdater<string>>;
  rows: readonly SettingRow[];
  narrowed: boolean;
  chosen: (filter: string) => boolean;
  filter: (filter: string) => void;
  clear: () => void;
}

/* what the page of a category shows and what its events do, worked out before it is drawn: the same for every category */
export function useCategoryTools({ category }: { category: ToolGroup }): DrawnCategoryTools {
  const [sought, seek] = useState('');
  const [filters, setFilters] = useState<ReadonlySet<string>>(new Set());
  return {
    sought,
    seek,
    /* the rows are of one category, so what is found of them is one group, or none */
    rows: toolGroups(category.rows, sought, filters).flatMap(group => group.rows),
    narrowed: wordsOf(sought).length > 0 || filters.size > 0,
    chosen: (filter: string) => filters.has(filter),
    filter: (filter: string) => {
      setFilters(now => {
        const next = new Set(now);
        if (!next.delete(filter)) {
          next.add(filter);
        }
        return next;
      });
    },
    clear: () => {
      seek('');
      setFilters(new Set());
    },
  };
}

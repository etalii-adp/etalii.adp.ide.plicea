/* What the Mapping shows of an evaluation: a row for every passage, in the order and under the headings of the document,
   a column for every goal, and what a passage does where the two meet. A goal opens into its targets, and a section that
   is closed is one row that adds up what is in it. Only the rows in sight are drawn, so that a document with hundreds of
   passages is as quick as a small one. */
import type { DeepReadonly } from '../../../../../../core/platform/shapes';
import type { SdgPassage } from '../../document';
import { GOALS, targetOf } from '../../format/goals';
import type { Section, Sectioned } from '../../format/sections';
import { type Verdict, type Weighed, statesOf } from '../../format/weighing';
import { type Look, fits } from '../looks';

export const ROW = 30;
export const COLUMN = 36;
type Passage = DeepReadonly<SdgPassage>;

export type MappingRow =
  | { readonly passage: Passage; readonly depth: number }
  | {
      readonly section: Section;
      readonly depth: number;
      /* what of it the search and the filter leave */
      readonly passages: readonly Passage[];
      readonly open: boolean;
    };
export interface Column {
  readonly goal: number;
  readonly name: string;
  /* the target, in a goal that is open */
  readonly target?: string;
  readonly first?: boolean;
  readonly last?: boolean;
}

/* more passages than this, and the sections of the first level start closed */
const MANY = 60;
const isOpen = (section: Section, look: Look, passages: number): boolean =>
  look.folds[section.id] ?? !(passages > MANY && section.depth === 1);

/** Whether a passage is asked for by the words and the filter: words of its name or quote, or the number of a target. */
export function asksFor(words: string, look: Look, at: Weighed, sections: Sectioned, read: boolean) {
  const said = words.trim().toLowerCase();
  const target = targetOf(said);
  const lost = (passage: Passage): boolean => read && !sections.places.has(passage.id);
  return (passage: Passage): boolean =>
    fits(look.filter, passage, at, lost) &&
    (!said ||
      (target
        ? (at.byPassage.get(passage.id) ?? []).some(one => one.target === target.number)
        : `${passage.name}\n${passage.quote}`.toLowerCase().includes(said)));
}

/** The rows of the Mapping: the sections that are open with their passages, a closed section as one row, and with a search or a filter only the passages that match. */
export function rowsOf(
  { root }: Sectioned,
  look: Look,
  asked: (passage: Passage) => boolean,
  narrow: boolean,
): MappingRow[] {
  const rows: MappingRow[] = [];
  const walk = (section: Section): void => {
    for (const passage of section.own) {
      if (asked(passage)) {
        rows.push({ passage, depth: section.depth });
      }
    }
    for (const kid of section.kids) {
      const passages = narrow ? kid.all.filter(asked) : kid.all;
      if (narrow && !passages.length) {
        continue;
      }
      const open = narrow || isOpen(kid, look, root.all.length);
      rows.push({ section: kid, depth: kid.depth - 1, passages, open });
      if (open) {
        walk(kid);
      }
    }
  };
  walk(root);
  return rows;
}
/** The element a row is. */
export const elementOfRow = (row: MappingRow): string =>
  'passage' in row ? `p:${row.passage.id}` : `s:${row.section.id}`;

export const columnsOf = (goal: number): Column[] =>
  GOALS.flatMap(one =>
    one.number === goal
      ? one.targets.map((target, at) => ({
          goal,
          name: target.name,
          target: target.number,
          first: !at,
          last: at === one.targets.length - 1,
        }))
      : [{ goal: one.number, name: one.name }],
  );
export const isIn = (verdict: Verdict, column: Column): boolean =>
  column.target ? verdict.target === column.target : targetOf(verdict.target)?.goal === column.goal;
/** Whether something of a column is not weighed yet. */
export const isLeft = (column: Column, at: Weighed): boolean =>
  (column.target ? [column.target] : (GOALS[column.goal - 1]?.targets ?? []).map(one => one.number)).some(
    target => statesOf(target, at)[0] === 'open',
  );

/** The sections around a passage, so that opening them brings its row out. */
export function openedTo(passage: string, { root }: Sectioned): Record<string, boolean> {
  const folds: Record<string, boolean> = {};
  const walk = (section: Section): boolean => {
    const has = section.own.some(one => one.id === passage) || section.kids.some(walk);
    if (has) {
      folds[section.id] = true;
    }
    return has;
  };
  walk(root);
  return folds;
}

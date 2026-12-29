/* How a person looks at an evaluation in this browser alone: which goal is open, which sections are closed, what is
   filtered. None of it is written into the file. And the sections of the documents that are open, which the Properties
   ask for as they are made without the views. */
import { useState } from 'preact/hooks';
import type { Item, ToolHost } from '../../../../../core/client/portal/tool/kit';
import type { SdgPassage } from '../document';
import type { DeepReadonly } from '../../../../../core/platform/shapes';
import { type Section, type Sectioned, sectionsOf } from '../format/sections';
import type { State, Verdict, Weighed } from '../format/weighing';

type Passage = DeepReadonly<SdgPassage>;
/** What the Mapping can be narrowed to. */
export type Filter = 'for' | 'against' | 'named' | 'proposed' | 'bare' | 'disputed' | 'lost';
export interface Look {
  /* the goal that is open into its targets; 0 for none */
  readonly goal: number;
  /* the sections that were opened (true) or closed (false) by hand, by their ids */
  readonly folds: Readonly<Record<string, boolean>>;
  readonly filter: Filter | '';
  /* what of the targets the ring brings forward */
  readonly state: State | '';
  readonly tensions: boolean;
  /* the sections the middle of the ring was opened into, from the whole document down */
  readonly path: readonly string[];
  readonly legend: boolean;
}
const FIRST: Look = { goal: 0, folds: {}, filter: '', state: '', tensions: false, path: [], legend: true };

/** How a person looks at an evaluation, and changing it. */
export function useLook(host: ToolHost, item: Item): [Look, (to: Partial<Look>) => void] {
  const key = `sdg-${item.id}`;
  const [, again] = useState(0);
  const look = { ...FIRST, ...(host.shell.looked(key) as Partial<Look> | null | undefined) };
  return [
    look,
    to => {
      host.shell.look(key, { ...look, ...(host.shell.looked(key) as Partial<Look> | null | undefined), ...to });
      again(count => count + 1);
    },
  ];
}

const opened = new Map<string, Sectioned>();
export const keepSections = (item: Item, sections: Sectioned): void => void opened.set(item.id, sections);
/** The sections of a document as its evaluation last showed them. */
export const sectionsNow = (item: Item): Sectioned | undefined => opened.get(item.id);
/** One section with every passage in it, also where the document was not read in this window yet. */
export const sectionNow = (item: Item, id: string, doc: Parameters<typeof sectionsOf>[1]): Section | undefined =>
  (sectionsNow(item) ?? sectionsOf(undefined, doc)).byId.get(id);

/** Whether a passage is one of those a filter asks for. */
export function fits(
  filter: Filter | '',
  passage: Passage,
  { byPassage, disputed }: Weighed,
  lost: (passage: Passage) => boolean,
): boolean {
  const verdicts: readonly Verdict[] = byPassage.get(passage.id) ?? [];
  switch (filter) {
    case '':
      return true;
    case 'proposed':
      return verdicts.some(one => one.proposed);
    case 'bare':
      return !verdicts.length;
    case 'disputed':
      return verdicts.some(one => disputed.has(one.id));
    case 'lost':
      return lost(passage);
    default:
      return verdicts.some(one => one.direction === filter);
  }
}

/* the filters of the Mapping, as their buttons say them */
export const FILTERS: ReadonlyArray<readonly [Filter, string]> = [
  ['for', 'Advances'],
  ['against', 'Works against'],
  ['named', 'Only named'],
  ['proposed', 'Proposed'],
  ['bare', 'No verdict'],
  ['disputed', 'Seen differently'],
  ['lost', 'Words gone'],
];

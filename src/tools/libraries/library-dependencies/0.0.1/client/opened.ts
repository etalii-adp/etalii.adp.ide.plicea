/* What the diagram of the dependencies shows and what a person does on it, worked out before it is drawn: opened.tsx holds
   only what is drawn. The source is read by the service of the tool, on the computer it is on, when a person presses
   Refresh and the first time the diagram is opened, and what was read is kept in the file of the diagram; everywhere
   else the diagram shows what that file holds. Which level is looked at, and what of the program, is a person's own. */
import { type Pick, rowOf } from '../composition';
import type { Line, PlacedCard } from '../layout';
import type { DependenciesView, Showing } from './program-sheet';
import { type Item, type Tool, type ToolHost, draw } from '../../../../../core/client/common/tool/kit';
import type { DependenciesLanguage } from '../language';
import { type VNode, h } from 'preact';

/** What is chosen once a switch is set to a value, or left open. */
export function withChoice(pick: Pick, id: string, value: string | undefined): Pick {
  const { [id]: _, ...others } = pick;
  return value === undefined ? others : { ...others, [id]: value };
}
/** The class of a line: how it gets in, whether it is part of what is looked at, and what it is lit up for. */
export function lineLook(line: Line, view: DependenciesView): string {
  const { laid, showing, selected } = view;
  const from = laid?.cards.get(line.from);
  const by = view.level === 'interfaces' ? 'constructor' : (from?.card.takes[line.row]?.by ?? 'constructor');
  const lit =
    selected !== undefined &&
    (from?.stands.includes(selected) || line.cards.includes(selected) || line.to === selected);
  return [
    'dp-line',
    `by-${by}`,
    showing?.active.has(line.id) ? '' : 'off',
    view.level !== 'interfaces' && showing?.wrong.has(rowOf(line.from, line.row)) ? 'wrong' : '',
    lit ? 'on' : '',
  ]
    .filter(Boolean)
    .join(' ');
}
export const isUsed = (placed: PlacedCard, showing: Showing): boolean => placed.stands.some(id => showing.used.has(id));

/* ---- the tool ---------------------------------------------------------------------------------------------------- */

export interface Drawn {
  readonly Dependencies: (props: { item: Item; host: ToolHost; language: DependenciesLanguage }) => VNode;
}
export const toolWith =
  (language: DependenciesLanguage, { Dependencies }: Drawn): Tool =>
  (area, item, host) => {
    draw(area, h(Dependencies, { key: item.id, item, host, language }));
  };

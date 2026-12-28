/* The links between the items of a level, as curves, and the ways of its canvas. */
import type { Item, Point, ToolboxGroup, View } from '../../types';
import { curve, curveLeft } from '../../tools/tool-parts';
import { $$ } from '../../../dom';
import { toolboxPart } from '../../window/given-parts';
import type { Arrows } from '../canvas-shared';
import { Clicks } from '../../../drag';
import { relationWays } from '../../../tool/kit/controls/select/held-select';
import { nth } from '../../../../../platform/present';

/* The canvas the document area shows: its level and the items on it, where each card is (a copy: a card that is dragged
   moves here, and its place is kept when it is let go), how far the plane is moved and zoomed, whether it is being
   moved now, and the arrows as they were last drawn. */
export interface Live {
  area: HTMLElement;
  level: Item;
  items: readonly Item[];
  places: Point[];
  view: View;
  panning: boolean;
  edges: Edge[];
  /* the arrow that is picked, by its key, and the curve of the arrow that is being drawn or changed */
  picked: string | null;
  /* an arrow that was drawn or changed and is picked before the storage has it: picked still once it is there */
  coming?: string | null;
  band: string | null;
  /* ends the watch of the level's collaboration, where it is shared */
  unwatch?: () => void;
}

/* An arrow as it is drawn: the pair it joins by their places among the items, the key it is known by, its curve, and
   where it starts and ends on the plane. */
export interface Edge {
  key: string;
  from: number;
  to: number;
  d: string;
  start: Point;
  end: Point;
}
export const keyOf = (from: Item, to: Item): string => `${from.id}>${to.id}`;
/* the curve of an arrow from one box of the plane to another, and where it starts and ends */
export function curveBetween(from: Point, fromSize: Size, to: Point, toSize: Size): Pick<Edge, 'd' | 'start' | 'end'> {
  if (Math.abs(from.x - to.x) < 140) {
    const downward = to.y > from.y;
    const x1 = from.x + fromSize.width / 2;
    const y1 = from.y + (downward ? fromSize.height : 0);
    const x2 = to.x + toSize.width / 2;
    const y2 = to.y + (downward ? -3 : toSize.height + 3);
    const dy = (y2 - y1) / 2;
    return {
      d: `M${x1} ${y1}C${x1} ${y1 + dy} ${x2} ${y2 - dy} ${x2} ${y2}`,
      start: { x: x1, y: y1 },
      end: { x: x2, y: y2 },
    };
  }
  if (to.x < from.x) {
    const start = { x: from.x, y: from.y + fromSize.height / 2 };
    const end = { x: to.x + toSize.width + 3, y: to.y + toSize.height / 2 };
    return { d: curveLeft(start.x, start.y, end.x, end.y), start, end };
  }
  const start = { x: from.x + fromSize.width, y: from.y + fromSize.height / 2 };
  const end = { x: to.x - 3, y: to.y + toSize.height / 2 };
  return { d: curve(start.x, start.y, end.x, end.y), start, end };
}
interface Size {
  width: number;
  height: number;
}
export const sizeOf = (card: HTMLElement): Size => ({ width: card.offsetWidth, height: card.offsetHeight });

/* the arrows: the relations of a model between its entity types, or the flows of a level between its children, from
   card to card as large as the cards are on the page */
export function edges({ area, level, items, places }: Live): Edge[] {
  const cards = $$('.card', area);
  return (level.relations ?? level.flows ?? [])
    .filter(rel => items.includes(rel[0]) && items.includes(rel[1]))
    .map((rel): [number, number] => [items.indexOf(rel[0]), items.indexOf(rel[1])])
    .filter(([from, to]) => cards[from] && cards[to])
    .map(([from, to]) => ({
      key: keyOf(nth(items, from), nth(items, to)),
      from,
      to,
      ...curveBetween(nth(places, from), sizeOf(nth(cards, from)), nth(places, to), sizeOf(nth(cards, to))),
    }));
}
/* whether the arrows of a level are its own to draw and change: those of a model are the relations of its document */
export const editable = (level: Item): boolean => !level.relations && !toolboxPart().lockedBy(level);
/* the arrows as the canvas draws them: the picked one with its ends, and the one that is being drawn */
export function arrowsOf(canvas: Live): Arrows {
  const picked = canvas.edges.find(edge => edge.key === canvas.picked);
  return {
    shown: canvas.edges.map(({ key, d }) => ({ key, d })),
    picked: picked?.key ?? null,
    ends: picked && !canvas.band ? [picked.start, picked.end] : null,
    band: canvas.band,
    editable: editable(canvas.level),
  };
}

/* the clicks on the cards, to tell a double click */
export const clicks = new Clicks();

/* the ways to work on a canvas whose arrows are its own: select and move, or draw arrows between its items
   (portal/tool/kit/controls/select.ts, as every canvas has them) */
export const CANVAS_WAYS: readonly ToolboxGroup[] = relationWays(
  'Click an item or an arrow to select it, Shift-click to add to the selection, drag over the empty canvas to select with a frame, drag what is selected to move it, and drag with the right button or with Space held to move around',
  'Drag from one item to another to draw an arrow between them; drag an end of a selected arrow to another item to change it',
);

/* What canvas.tsx and the module that draws it both use, without markup: its types, its constants and its helpers. The
   template imports nothing of its module, which draws it, so what both read is here. */
import type { Severity, KindInfo } from '../types';
import type { KeyScope } from '../../keys';
import type { Point, Item } from '../types';
import { worstSeverity } from '../severity';
import { KINDS } from '../kinds';
import { present } from '../../../../platform/present';

/* what the canvas asks for: what the pointer, the wheel and the keys do on the plane get the event, for where it
   happened and with what; the buttons say what they are for */
export interface CanvasActions {
  hover: (inside: boolean) => void;
  press: (event: PointerEvent) => void;
  wheel: (event: WheelEvent) => void;
  menu: (event: MouseEvent) => void;
  /* the keys of the canvas: the commands of the selected card's menu, and the keys of its ways, notes and arrows */
  keys: KeyScope;
  up: () => void;
  animate: () => void;
  zoom: (by: number) => void;
  fit: () => void;
  shared: () => void;
  share: () => void;
}

/* at says where each card is, by its place among the items; view is how far the plane is moved and zoomed, and panning
   says that it is being moved now; paths are the arrows between the cards, which follow from how large the cards turned
   out; selected is the item whose card is marked, and none while a note is selected; notes are the notes on the plane,
   colours the colours a note can have, and noteOn what a note asks for */
/* An arrow on the canvas: which pair it joins (key), and its curve. The arrow that is picked has its two ends as
   handles, which are dragged to another card; band is the arrow being drawn, from a card to the pointer. */
export interface ArrowView {
  key: string;
  d: string;
}

export interface Arrows {
  shown: readonly ArrowView[];
  picked: string | null;
  ends: readonly [Point, Point] | null;
  band: string | null;
  /* the arrows can be picked, drawn and changed: a level whose arrows are not the relations of a model */
  editable: boolean;
}

/* what Card shows and what its events do, worked out before it is drawn */
export function useCard({ item, place, at, selected }: { item: Item; place: number; at: Point; selected: boolean }): {
  severity: Severity | null;
  kind: KindInfo;
  item: Item;
  place: number;
  at: Point;
  selected: boolean;
} {
  const severity = worstSeverity(item);
  const kind = present(KINDS[item.kind], 'KINDS[item.kind]');
  return { severity, kind, item, place, at, selected };
}

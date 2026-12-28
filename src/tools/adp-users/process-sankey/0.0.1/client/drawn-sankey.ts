/* What the template of a Sankey diagram is given to draw. */
import { type Bar, GEOMETRY } from './arranging/geometry';
import { type Laid, laidOut } from './arranging/layout';
import type {
  Collaborator,
  HeldSelect,
  KeyScope,
  MenuEntry,
  Presence,
} from '../../../../../core/client/portal/tool/kit';
import type { RefObject } from 'preact';
import type { Finding } from './arranging/thickness-and-findings';
import type { Read } from './diagram-group';
import { nth } from '../../../../../core/platform/present';

/* A node dragged up or down its column: how far, and where it lands there once it is let go. */
export interface Dragging {
  at: number;
  dy: number;
  /* the height on the plane of the line that shows where it lands */
  slot: number;
}

/* the height of the line that shows where a node dragged to a middle lands in its column */
export function slotOf(column: readonly Bar[], dragged: Bar, middle: number): number {
  const others = column.filter(bar => bar !== dragged);
  const before = others.find(bar => bar.y + bar.height / 2 > middle);
  if (before) {
    return before.y - GEOMETRY.gap / 2;
  }
  const last = others[others.length - 1];
  return last ? last.y + last.height + GEOMETRY.gap / 2 : dragged.y;
}

/* what Sankey is drawn with (useSankey) */
export interface DrawnSankey {
  laid: Laid | null;
  shared: Presence | null;
  others: readonly Collaborator[];
  renaming: string | null;
  rename: (element: string | null) => void;
  typedIn: (element: string, text: string) => void;
  stopTyping: () => void;
  renamingNow: RefObject<string | null>;
  plane: RefObject<HTMLDivElement | null>;
  band: string | null;
  dragging: Dragging | null;
  refused: string | null;
  clearRefused: () => void;
  relating: boolean;
  held: HeldSelect;
  selecting: {
    ids: readonly string[];
    on: (element: string) => boolean;
    press: (element: string) => (event: PointerEvent) => void;
    band: (elements: readonly string[], adds: boolean) => void;
    key: (event: KeyboardEvent) => boolean;
  };
  findingOf: ReadonlyMap<string, Finding>;
  keys: KeyScope;
  menu: (event: MouseEvent) => void;
  everything: () => MenuEntry[];
  pressNode: (at: number) => (event: PointerEvent) => void;
  boxOf: (id: string) => { x: number; y: number; width: number; height: number } | undefined;
  looked: () => void;
  pointed: (event: PointerEvent) => void;
  away: () => void;
  unfollow: (event: PointerEvent) => void;
  follow: (id: string | null) => void;
}

/* the node an arrow key walks to from a node: up and down its column, left to the first node that flows into it and
   right to the first it flows to; -1 where there is none */
export function walked(doc: Read, at: number, key: string): number {
  const laid = laidOut(doc);
  const bar = laid.byNode.get(at);
  if (!bar) {
    return -1;
  }
  if (key === 'ArrowUp' || key === 'ArrowDown') {
    const column = nth(laid.columns, bar.column);
    return column[column.indexOf(at) + (key === 'ArrowUp' ? -1 : 1)] ?? -1;
  }
  const band = laid.bands.find(one => (key === 'ArrowLeft' ? one.to === bar : one.from === bar));
  return band ? (key === 'ArrowLeft' ? band.from.at : band.to.at) : -1;
}

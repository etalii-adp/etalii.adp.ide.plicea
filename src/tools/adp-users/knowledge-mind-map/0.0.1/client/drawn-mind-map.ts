/* What the template of a mind map is given to draw, and where a dragged node lands. */
import type { Placed, PlacedNote } from './laid-out';
import { parentOf, placeOf } from './operations';
import type {
  Collaborator,
  Item,
  KeyScope,
  MenuEntry,
  Presence,
  StickyNotesOf,
  ToolHost,
  Together,
} from '../../../../../core/client/portal/tool/kit';
import type { RefObject } from 'preact';
import type { MindMapDocument } from '../document';

/* The node a dragged node is let go onto, where the pointer is over one, and where it is not the place among its
   siblings it goes to: a node that is not one of its siblings takes it wherever the pointer is on it; a sibling takes
   it while the pointer is on the half of it nearer to the dragged node, and changes places with it once the pointer is
   further, so that a sibling can be reached to be let go onto before it moves aside. None of the dragged node's own,
   nor the dragged node itself, takes it. */
export function dropOn(
  nodes: readonly Placed[],
  dragged: string,
  at: { x: number; y: number },
): { onto?: string; swap?: number } | undefined {
  /* nothing where the pointer is over no node, and neither onto nor swap where it is over the dragged node's own */
  const own = nodes.find(one => one.path === dragged);
  for (const one of nodes) {
    const high = one.height;
    if (at.x < one.x || at.x > one.x + one.width || at.y < one.y || at.y > one.y + high) {
      continue;
    }
    if (one.path === dragged || one.path.startsWith(`${dragged}.`)) {
      return {};
    }
    if (one.path === 'r' || parentOf(one.path) !== parentOf(dragged) || !own) {
      return { onto: one.path };
    }
    /* how far into the sibling the pointer is, from the side the dragged node is on: 0 at its near edge, 1 at its far */
    const into = own.y < one.y ? (at.y - one.y) / high : (one.y + high - at.y) / high;
    return into < 0.6 ? { onto: one.path } : { swap: placeOf(one.path) };
  }
  return undefined;
}

/* the node a key walks to from a node: the one above or below it among the siblings that show on its side, the first
   of its branches that show on a side, or the node it is under */
export function walk(nodes: readonly Placed[], from: Placed, key: string): Placed | undefined {
  const parent = from.path === 'r' ? null : parentOf(from.path);
  if (key === 'ArrowUp' || key === 'ArrowDown') {
    if (parent === null) {
      return undefined;
    }
    const row = nodes.filter(node => parentOf(node.path) === parent && node.side === from.side && node.path !== 'r');
    row.sort((one, other) => one.y - other.y);
    const at = row.indexOf(from) + (key === 'ArrowUp' ? -1 : 1);
    return row[at];
  }
  const outward = key === 'ArrowRight' ? 1 : -1;
  if (from.side === -outward) {
    return nodes.find(node => node.path === parent);
  }
  const under = nodes.filter(node => parentOf(node.path) === from.path && node.side === (from.side || outward));
  under.sort((one, other) => Math.abs(one.y - from.y) - Math.abs(other.y - from.y));
  return under[0];
}

/* what MindMap is drawn with (useMindMap) */
export type DrawnMindMap =
  | {
      stop: 0;
      up: (() => void) | undefined;
    }
  | {
      stop: 1;
      host: ToolHost;
      item: Item;
      picked: string;
      pick: (element: string) => void;
      named: (link: string | undefined) => Item | undefined;
      open: (item: Item, element?: string) => void;
      up: (() => void) | undefined;
      locked: boolean;
      together: Together | undefined;
      shared: Presence | null;
      dragging: { path: string; to: number; of: object; onto?: string | undefined } | null;
      renaming: string | null;
      rename: (element: string | null) => void;
      renamingNow: RefObject<string | null>;
      focusing: RefObject<boolean>;
      plane: RefObject<HTMLDivElement | null>;
      notes: StickyNotesOf;
      looked: () => void;
      pointed: (event: PointerEvent) => void;
      away: () => void;
      unfollow: (event: PointerEvent) => void;
      linked: ReadonlySet<string>;
      moving: string;
      onto: string;
      nodes: Placed[];
      placedNotes: PlacedNote[];
      width: number;
      height: number;
      others: readonly Collaborator[];
      boxOf: (id: string) => { x: number; y: number; width: number; height: number } | undefined;
      run: (operation: (doc: MindMapDocument) => string, typing?: boolean) => void;
      typed: (path: string, text: string) => void;
      actions: (path: string) => MenuEntry[];
      everything: (at: { x: number; y: number } | null) => MenuEntry[];
      keys: KeyScope;
      press: (event: PointerEvent, path: string) => void;
    };

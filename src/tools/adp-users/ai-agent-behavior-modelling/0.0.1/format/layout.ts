/* Where each node of an agent behavior model is drawn, as the standalone IDE lays it out (etalii.adp
   definitions/diagrams/agent-behavior-modelling.md, "Layout"): a top-down tidy tree, each node's children left to right
   in the order the Markdown lists them, each subtree packed as close to its left neighbour as their outlines allow
   (Reingold-Tilford) and each parent centred over its first and last child. The order is the meaning: a child that
   drifted right of its next sibling would draw another program than the file holds, so across a node's place is
   always the computed one. Down, all children of one parent share one row, drawn at the first height the registration
   stores for any of its nodes, or hanging below its parent where none is, and never closer to the parent than the least
   gap; so everything beneath a row follows it. Top-left corners, as the registration stores them. Nothing here draws. */
import type { AbmNode, Behavior } from './abm-shapes';
import { nth, present } from '../../../../../core/platform/present';

/* every node is 200 by 60; neighbouring subtrees are 28 apart, a parent's bottom 56 above its children's top */
export const NODE = { width: 200, height: 60 } as const;
export const GAP_X = 28;
export const GAP_Y = 56;
/* the least gap a dragged row keeps below its parent */
export const LEAST_GAP = 16;

export interface Corner {
  x: number;
  y: number;
}

type Outline = Array<{ left: number; right: number }>;

/* places outlines left to right, each as far left as keeps the gap clear of everything before it at every depth they
   share: each one's offset, and the outline of them all */
function pack(outlines: readonly Outline[], gap: number): { offsets: number[]; outline: Outline } {
  const offsets: number[] = [];
  const combined: Outline = [];
  for (const outline of outlines) {
    let offset = 0;
    if (combined.length) {
      offset = -Infinity;
      for (let depth = 0; depth < Math.min(combined.length, outline.length); depth++) {
        offset = Math.max(offset, nth(combined, depth).right + gap - nth(outline, depth).left);
      }
    }
    offsets.push(offset);
    outline.forEach((level, depth) => {
      const [left, right] = [level.left + offset, level.right + offset];
      if (depth < combined.length) {
        combined[depth] = {
          left: Math.min(nth(combined, depth).left, left),
          right: Math.max(nth(combined, depth).right, right),
        };
      } else {
        combined.push({ left, right });
      }
    });
  }
  return { offsets, outline: combined };
}

/* the top-left of every node, by place, as the tree alone places it, the leftmost node at 0 */
export function computed(behavior: Behavior): Map<string, Corner> {
  const offsets = new Map<string, number>();
  const outlines = new Map<string, Outline>();
  /* the nodes are in the order of the file, depth first, so walking them backwards meets every child before its
     parent */
  for (const node of [...behavior.nodes].reverse()) {
    const { offsets: placed, outline } = pack(
      node.children.map(id => present(outlines.get(id), 'outlines.get(id)')),
      GAP_X,
    );
    if (!placed.length) {
      outlines.set(node.id, [{ left: 0, right: NODE.width }]);
      continue;
    }
    const left = (nth(placed, 0) + nth(placed, placed.length - 1)) / 2;
    placed.forEach((at, i) => offsets.set(nth(node.children, i), at - left));
    outlines.set(node.id, [
      { left: 0, right: NODE.width },
      ...outline.map(level => ({ left: level.left - left, right: level.right - left })),
    ]);
  }
  /* the roots side by side, with a wider gap between whole trees */
  const { offsets: rootLefts } = pack(
    behavior.roots.map(root => present(outlines.get(root.id), 'outlines.get(root.id)')),
    GAP_X * 2,
  );
  const corners = new Map<string, Corner>();
  const place = (id: string, left: number, depth: number): void => {
    corners.set(id, { x: left, y: depth * (NODE.height + GAP_Y) });
    for (const child of present(behavior.byId.get(id), 'behavior.byId.get(id)').children) {
      place(child, left + present(offsets.get(child), 'offsets.get(child)'), depth + 1);
    }
  };
  behavior.roots.forEach((root, i) => {
    place(root.id, nth(rootLefts, i), 0);
  });
  const shift = corners.size ? Math.min(...[...corners.values()].map(corner => corner.x)) : 0;
  for (const corner of corners.values()) {
    corner.x -= shift;
  }
  return corners;
}

/* the top-left of every node with the rows the registration keeps: the computed x, and the height of its row */
export function arranged(behavior: Behavior, stored: ReadonlyMap<string, Corner>): Map<string, Corner> {
  const across = computed(behavior);
  const corners = new Map<string, Corner>();
  const row = (ids: readonly string[], hanging: number, floor: number): void => {
    const dragged = ids.map(id => stored.get(id)?.y).find(y => y !== undefined && Number.isFinite(y));
    const y = Math.max(dragged ?? hanging, floor);
    for (const id of ids) {
      corners.set(id, { x: present(across.get(id), 'across.get(id)').x, y });
      row(
        present(behavior.byId.get(id), 'behavior.byId.get(id)').children,
        y + NODE.height + GAP_Y,
        y + NODE.height + LEAST_GAP,
      );
    }
  };
  row(
    behavior.roots.map(root => root.id),
    0,
    -Infinity,
  );
  return corners;
}

/* the ids of a node and of everything beneath it */
export function subtreeOf(behavior: Behavior, id: string): string[] {
  const ids: string[] = [];
  const visit = (one: string): void => {
    ids.push(one);
    for (const child of behavior.byId.get(one)?.children ?? []) {
      visit(child);
    }
  };
  visit(id);
  return ids;
}

/* Which node of a tree read again is which node of the tree before it. A node's id is its place, so a move gives the
   node and every node it passed another id; what is drawn of a node has to stay its own all the same, or a node is
   seen to slide from where another one stood. A node is the one that stood at its place where that one says the
   same, then one from another place that says the same, in the order of the file, then the one that stood at its
   place saying something else (a label typed over, another kind), and otherwise it is new. Two nodes that say the same
   cannot be told apart so, which is why an edit that knows where it put every node says it (`places`, from the place
   before to the place after), and is believed first. Returns what each node of the tree is drawn as: the name it had
   before, or one that `fresh` gives. */
export function drawnAfter(
  before: Behavior | undefined,
  names: ReadonlyMap<string, string>,
  after: Behavior,
  fresh: () => string,
  places?: ReadonlyMap<string, string>,
): Map<string, string> {
  const says = (node: AbmNode): string => JSON.stringify([node.kind, node.attempts, node.label, node.notes]);
  const taken = new Set<string>();
  const found = new Map<string, string>();
  const take = (node: AbmNode, was: AbmNode | undefined): void => {
    const name = was && !taken.has(was.id) ? names.get(was.id) : undefined;
    if (was && name !== undefined) {
      taken.add(was.id);
      found.set(node.id, name);
    }
  };
  for (const [from, to] of places ?? []) {
    const node = after.byId.get(to);
    if (node) {
      take(node, before?.byId.get(from));
    }
  }
  for (const node of after.nodes) {
    const was = found.has(node.id) ? undefined : before?.byId.get(node.id);
    if (was && says(was) === says(node)) {
      take(node, was);
    }
  }
  const elsewhere = new Map<string, AbmNode[]>();
  for (const was of before?.nodes ?? []) {
    if (!taken.has(was.id)) {
      elsewhere.set(says(was), [...(elsewhere.get(says(was)) ?? []), was]);
    }
  }
  for (const node of after.nodes) {
    if (!found.has(node.id)) {
      take(node, elsewhere.get(says(node))?.shift());
    }
  }
  for (const node of after.nodes) {
    if (!found.has(node.id)) {
      take(node, before?.byId.get(node.id));
    }
  }
  return new Map(after.nodes.map(node => [node.id, found.get(node.id) ?? fresh()]));
}

/* the siblings of a node, its parent's children or the roots, by their places */
export const siblingsOf = (behavior: Behavior, id: string): string[] => {
  const parent = behavior.byId.get(id)?.parent;
  return parent
    ? present(behavior.byId.get(parent), 'behavior.byId.get(parent)').children
    : behavior.roots.map(root => root.id);
};

/* What dropping a node with its top-left at a point means, as the standalone IDE's drag has it: the node goes before
   the first other sibling whose middle is right of the drop's, and its row goes to the drop's height, never closer to
   its parent than the least gap. Each sibling's subtree is packed left to right in the new order, from where the first
   began and with the gap they had, so that the siblings step aside to show where the node lands. */
export interface Drop {
  from: number;
  to: number;
  /* the height the row is drawn at, and how far everything in it moves */
  y: number;
  dy: number;
  /* whether the drop changes nothing */
  nothing: boolean;
  offsets: Map<string, { dx: number; dy: number }>;
}

/* Where a node that is dragged to a corner of another would go in the behavior tree, or nothing where it cannot go
   there. */
export function dropOf(
  behavior: Behavior,
  corners: ReadonlyMap<string, Corner>,
  id: string,
  corner: Corner,
): Drop | null {
  const node = corners.get(id);
  if (!node) {
    return null;
  }
  const row = siblingsOf(behavior, id);
  const from = row.indexOf(id);
  const others = row.filter(one => one !== id);
  const middle = corner.x + NODE.width / 2;
  const to = others.filter(one => present(corners.get(one), 'corners.get(one)').x + NODE.width / 2 < middle).length;
  const parent = behavior.byId.get(id)?.parent;
  const floor = parent ? present(corners.get(parent), 'corners.get(parent)').y + NODE.height + LEAST_GAP : -Infinity;
  const y = Math.max(corner.y, floor);
  const dy = y - node.y;
  const subtrees = new Map(row.map(one => [one, subtreeOf(behavior, one)]));
  const extent = (one: string): { left: number; right: number } => {
    const xs = present(subtrees.get(one), 'subtrees.get(one)').map(
      member => present(corners.get(member), 'corners.get(member)').x,
    );
    return { left: Math.min(...xs), right: Math.max(...xs) + NODE.width };
  };
  const first = extent(nth(row, 0));
  const gap = row.length > 1 ? extent(nth(row, 1)).left - first.right : 0;
  const order = [...others];
  order.splice(to, 0, id);
  const offsets = new Map<string, { dx: number; dy: number }>();
  let left = first.left;
  for (const one of order) {
    const span = extent(one);
    for (const member of present(subtrees.get(one), 'subtrees.get(one)')) {
      offsets.set(member, { dx: left - span.left, dy });
    }
    left += span.right - span.left + gap;
  }
  return { from, to, y, dy, nothing: from === to && Math.abs(dy) < 0.5, offsets };
}

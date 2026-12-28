/* What is shared of a mind map, put back into the map. */
import { nth, present } from '../../../../../../core/platform/present';
import {
  ID,
  MAP_ID,
  type MindMapObject,
  type MindNoteObject,
  type MindObject,
  type MindShared,
  type MindTree,
  type MindTreeNode,
  isNode,
  newNodeId,
} from './nodes';

/* The places of a row of siblings that keep the order they had: the longest run of them, from the first to the last,
   whose orders go up (a longest increasing subsequence). The others were added or moved. */
function keeping(orders: ReadonlyArray<number | undefined>): Set<number> {
  const tails: number[] = [];
  const before = new Map<number, number>();
  orders.forEach((order, place) => {
    if (order === undefined) {
      return;
    }
    let [low, high] = [0, tails.length];
    while (low < high) {
      const mid = (low + high) >> 1;
      if (present(orders[nth(tails, mid)], 'orders[tails[mid]]') < order) {
        low = mid + 1;
      } else {
        high = mid;
      }
    }
    if (low) {
      before.set(place, nth(tails, low - 1));
    }
    tails[low] = place;
  });
  const kept = new Set<number>();
  for (let place = tails.at(-1); place !== undefined; place = before.get(place)) {
    kept.add(place);
  }
  return kept;
}

/* The nodes of a tree a person changed, with the orders they had before where they keep their place among their
   siblings, and new ones between those where they do not. A node without an id, as one a person just added, gets one:
   the id of a node that was there before, under the same node and with the same text and gone otherwise, or a new
   one. A node that has an id another node of the tree has already gets a new one. */
export function nodesOf(tree: MindTree, before?: MindShared): MindShared {
  const was = new Map((before?.objects ?? []).filter(isNode).map(object => [object.id, object]));
  const taken = new Set<string>();
  /* the ids of the tree, so that one that is gone otherwise is known */
  const named = new Set<string>();
  const nameAll = (node: MindTreeNode): void => {
    if (node.id) {
      named.add(node.id);
    }
    for (const child of node.children ?? []) {
      nameAll(child);
    }
  };
  nameAll(tree.root);
  const unclaimed = (before?.objects ?? []).filter(isNode).filter(object => !named.has(object.id));
  const idOf = (node: MindTreeNode, parent: string): string => {
    if (node.id && ID.test(node.id) && !taken.has(node.id)) {
      return node.id;
    }
    const same = unclaimed.findIndex(
      object => object.parent === parent && object.text === node.text && !taken.has(object.id),
    );
    if (same >= 0) {
      return nth(unclaimed.splice(same, 1), 0).id;
    }
    let id = newNodeId();
    while (taken.has(id) || was.has(id)) {
      id = newNodeId();
    }
    return id;
  };
  const objects: Array<MindObject | MindNoteObject | MindMapObject> = [];
  const add = (node: MindTreeNode, id: string, parent: string, order: number): void => {
    taken.add(id);
    objects.push({
      id,
      parent,
      order,
      text: node.text,
      ...(node.note !== undefined ? { note: node.note } : {}),
      ...(node.link !== undefined ? { link: node.link } : {}),
      ...(node.colour !== undefined ? { colour: node.colour } : {}),
      ...(node.folded ? { folded: true as const } : {}),
      ...(node.mode !== undefined ? { mode: node.mode } : {}),
    });
    const children = node.children ?? [];
    const ids = children.map(child => idOf(child, id));
    const orders = ids.map(child =>
      was.get(child)?.parent === id ? present(was.get(child), 'was.get(child)').order : undefined,
    );
    const kept = keeping(orders);
    const placed = ordersFor(orders, kept);
    children.forEach((child, place) => {
      add(child, nth(ids, place), id, nth(placed, place));
    });
  };
  const rootId = idOf(tree.root, '');
  const root = was.get(rootId);
  add(tree.root, rootId, '', root?.parent === '' ? root.order : 0);
  /* the notes, each with an id of its own: one it has that no node nor note took yet, or a new one */
  for (const note of tree.notes ?? []) {
    let id = note.id && ID.test(note.id) && note.id !== MAP_ID && !taken.has(note.id) ? note.id : newNodeId();
    while (taken.has(id)) {
      id = newNodeId();
    }
    taken.add(id);
    objects.push({ ...note, id, kind: 'note' });
  }
  if (tree.mode && tree.mode !== 'compact') {
    objects.push({ id: MAP_ID, kind: 'map', mode: tree.mode });
  }
  return { objects };
}

/* the orders of a row of siblings: those kept as they were, and the others evenly between the kept ones around them */
function ordersFor(orders: ReadonlyArray<number | undefined>, kept: ReadonlySet<number>): number[] {
  const placed: number[] = [];
  let place = 0;
  while (place < orders.length) {
    if (kept.has(place)) {
      placed.push(present(orders[place], 'orders[place]'));
      place++;
      continue;
    }
    let end = place;
    while (end < orders.length && !kept.has(end)) {
      end++;
    }
    const low = place ? placed[place - 1] : undefined;
    const high = end < orders.length ? orders[end] : undefined;
    const count = end - place;
    for (let one = 1; one <= count; one++) {
      placed.push(
        low !== undefined && high !== undefined
          ? low + ((high - low) * one) / (count + 1)
          : low !== undefined
            ? low + one
            : high !== undefined
              ? high - (count + 1 - one)
              : one - 1,
      );
    }
    place = end;
  }
  return placed;
}

/* whether a tree has a node or a note without an id, or two of one id, which a collaboration gives one before it
   shares it */
export function needsIds(tree: MindTree): boolean {
  const seen = new Set<string>();
  const lacks = (node: MindTreeNode): boolean => {
    if (!node.id || !ID.test(node.id) || seen.has(node.id)) {
      return true;
    }
    seen.add(node.id);
    return (node.children ?? []).some(lacks);
  };
  if (lacks(tree.root)) {
    return true;
  }
  for (const note of tree.notes ?? []) {
    if (!note.id || !ID.test(note.id) || seen.has(note.id)) {
      return true;
    }
    seen.add(note.id);
  }
  return false;
}

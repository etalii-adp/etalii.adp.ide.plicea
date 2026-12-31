/* What Agent behavior modeling is made of beside what it draws (opened.tsx): the Toolbox, which offers the eleven kinds
   of node by their family, the ways to work (Select, and Relation to move a node under another by a line drawn from the
   new parent), where a node dropped from the Toolbox goes, the Properties of a node, its context menu and keys, and the
   drag that moves a row and reorders it. Every change is an edit of the Markdown file (format/edit.ts) through the
   editor of the page, one step of Undo; a drag and Arrange change the registration beside it too, both files as one
   step (format/arrange.ts). The tree is drawn as the standalone IDE draws it (format/layout.ts). */
import { type Family, KINDS, familyOf } from '../format/kinds';
import {
  type Adding,
  type DeepReadonly,
  type Item,
  type Point,
  type ToolHost,
  type ToolboxGroup,
  relationWays,
  slug,
} from '../../../../../core/client/portal/tool/kit';
import type { AbmNode, Behavior } from '../format/abm-shapes';
import { type Corner, NODE, arranged } from '../format/layout';
import { present } from '../../../../../core/platform/present';
import { readBehavior, takesAnotherChild } from '../format/body';
import { kind } from '../tool';
import { readRegistration, registrationPath } from '../format/registration';
import type { AbmBox } from '../document';
import { removeNode } from '../format/move-node';
import { type Edited, addNode } from '../format/edit';
import { namesIn } from '../../../../../core/platform/fields';

/* the room around the tree on its plane */
export const MARGIN = 40;

/* what a family of node is called, and the color it is drawn in, as the standalone IDE colors it */
export const FAMILIES: Readonly<Record<Family, { label: string; colour: string }>> = {
  composite: { label: 'Composites', colour: 'green' },
  decorator: { label: 'Wrappers', colour: 'yellow' },
  leaf: { label: 'Leaves', colour: 'blue' },
};
const FAMILY_COLORS: Partial<Record<string, string>> = { composite: 'green', decorator: 'yellow' };
/* the color a node is filled with: composites green, wrappers yellow, a Check blue, a Do gray, an Ask the user and a
   Delegate teal */
export const colorOf = (kind: string): string =>
  FAMILY_COLORS[familyOf(kind)] ?? (kind === 'check' ? 'blue' : kind === 'action' ? 'muted' : 'teal');

/* the element of a node, as the page names what is selected */
export const elementOf = (id: string): string => `n.${id}`;
export const nodeIdOf = (element: string): string | undefined =>
  element.startsWith('n.') ? element.slice(2) : undefined;

/* the Toolbox: the eleven kinds of node, by their family */
export const OFFERS: readonly ToolboxGroup[] = namesIn(FAMILIES).map(family => ({
  title: FAMILIES[family].label,
  entries: KINDS.filter(one => one.family === family).map(one => ({
    id: one.id,
    label: one.menu,
    icon: one.icon,
    colour: colorOf(one.id),
  })),
}));

/* the ways to work on a behavior model: select and drag, or draw a line from a node to another to move the second under
   the first */
export const WAYS = relationWays(
  'Click a node to select it, Shift-click to add to the selection, drag over the empty diagram to select with a frame, and drag a node to move its row or to put it at another place among its siblings',
  'Drag from a node to another to move the second, with everything beneath it, under the first as its last child',
);

/* what the refusal of a drop from the Toolbox says, as the definition words it */
export const NO_PLACE =
  'Drop the node below the node it belongs under: a Do in order, a Try in order, a Do together, or a Retry, Repeat until, Only while or Ask approval before that has no child yet.';

/* ---- the tree as it is drawn --------------------------------------------------------------------------------------- */

export interface Placed {
  node: AbmNode;
  x: number;
  y: number;
}
export interface Laid {
  boxes: Placed[];
  byId: Map<string, Placed>;
  /* the lines from each parent to its children, at right angles, by the child */
  joints: Array<{ d: string; child: string }>;
  width: number;
  height: number;
}

/* the line from a parent's bottom middle to a child's top middle, at right angles */
export const jointOf = (parent: Corner, child: Corner): string => {
  const [from, to] = [parent.x + NODE.width / 2, child.x + NODE.width / 2];
  const bar = (parent.y + NODE.height + child.y) / 2;
  return `M${from.toFixed(1)} ${(parent.y + NODE.height).toFixed(1)}V${bar.toFixed(1)}H${to.toFixed(1)}V${(child.y - 1).toFixed(1)}`;
};

/* every node where it is drawn, moved by the offsets a drag gives, on a plane with room around it */
export function laidOut(
  behavior: Behavior,
  stored: ReadonlyMap<string, Corner>,
  offsets?: ReadonlyMap<string, { dx: number; dy: number }>,
): Laid {
  const corners = arranged(behavior, stored);
  const top = Math.min(0, ...[...corners.values()].map(corner => corner.y));
  const boxes: Placed[] = behavior.nodes.map(node => {
    const corner = present(corners.get(node.id), 'corners.get(node.id)');
    const offset = offsets?.get(node.id);
    return {
      node,
      x: corner.x + MARGIN + (offset?.dx ?? 0),
      y: corner.y - top + MARGIN + (offset?.dy ?? 0),
    };
  });
  return laidOf(boxes);
}

/* nodes that have their places, with the lines between them and the plane they need */
export function laidOf(boxes: Placed[]): Laid {
  const byId = new Map(boxes.map(box => [box.node.id, box]));
  const joints = boxes.flatMap(box =>
    box.node.parent
      ? [{ d: jointOf(present(byId.get(box.node.parent), 'byId.get(box.node.parent)'), box), child: box.node.id }]
      : [],
  );
  return {
    boxes,
    byId,
    joints,
    width: Math.max(NODE.width, ...boxes.map(box => box.x + NODE.width)) + MARGIN,
    height: Math.max(NODE.height, ...boxes.map(box => box.y + NODE.height)) + MARGIN,
  };
}

/** Where on the plane the layout counts from: inside the room around the tree, which grows upwards with it. */
export const originOf = (behavior: Behavior, stored: ReadonlyMap<string, Corner>): Point => ({
  x: MARGIN,
  y: MARGIN - Math.min(0, ...[...arranged(behavior, stored).values()].map(corner => corner.y)),
});
/* the plane's point as the layout has it, without the room around the tree */
const toCorner = (behavior: Behavior, stored: ReadonlyMap<string, Corner>, point: Point): Point => {
  const origin = originOf(behavior, stored);
  return { x: point.x - origin.x, y: point.y - origin.y };
};

/* Where a node dropped from the Toolbox at a point goes, as the definition places it (underNearestAbove): under the
   node above the point that can take another child and is nearest by |x - cx| + 2 (y - cy), before the first of its
   children whose middle is right of the point. An empty tree takes it as its root; a drop with nothing above it is
   refused. */
export function placeOfDrop(
  behavior: Behavior,
  stored: ReadonlyMap<string, Corner>,
  point: Point,
): { parent: string | undefined; index: number } | null {
  if (!behavior.nodes.length) {
    return { parent: undefined, index: 0 };
  }
  const at = toCorner(behavior, stored, point);
  const corners = arranged(behavior, stored);
  const middle = (id: string): Point => {
    const corner = present(corners.get(id), 'corners.get(id)');
    return { x: corner.x + NODE.width / 2, y: corner.y + NODE.height / 2 };
  };
  let best: AbmNode | undefined;
  let rank = Infinity;
  for (const node of behavior.nodes) {
    const centre = middle(node.id);
    if (!takesAnotherChild(node) || centre.y >= at.y) {
      continue;
    }
    const ranked = Math.abs(at.x - centre.x) + 2 * (at.y - centre.y);
    if (ranked < rank) {
      [best, rank] = [node, ranked];
    }
  }
  if (!best) {
    return null;
  }
  return { parent: best.id, index: best.children.filter(child => middle(child).x < at.x).length };
}

/* ---- the editor of the page ------------------------------------------------------------------------------------- */

/* the name the file of an item has in its folder, and the registration beside it */
export const fileOf = (item: Item): string => item.file ?? slug(item.name) + kind.stored;

/* the registration of an item as the page has it: its text, undefined while it is on its way, and its version */
export function registrationOf(
  host: ToolHost,
  item: Item,
): { text: string | undefined; version: string; arriving: boolean; path: string } {
  const path = registrationPath(fileOf(item));
  if (!item.parent) {
    return { text: undefined, version: '', arriving: false, path };
  }
  const file = host.hierarchy.file(item.parent, path, true);
  if (file === undefined) {
    return { text: undefined, version: '', arriving: true, path };
  }
  return {
    text: file.notText ? undefined : file.text,
    version: file.notText ? '' : file.version,
    arriving: false,
    path,
  };
}

/* the node an element names, in a document */
export const nodeIn = (
  box: DeepReadonly<AbmBox>,
  element: string,
): { behavior: Behavior; node: AbmNode } | undefined => {
  const id = nodeIdOf(element);
  const behavior = readBehavior(box.text);
  const node = id ? behavior.byId.get(id) : undefined;
  return node ? { behavior, node } : undefined;
};

/* the text with the nodes of elements taken away, each with what is beneath it: the deepest and latest first, so that
   the places of the others hold */
export function removedAll(text: string, elements: readonly string[]): string {
  const ids = elements.flatMap(element => nodeIdOf(element) ?? []);
  const kept = ids.filter(id => !ids.some(other => other !== id && id.startsWith(other + '.')));
  const order = [...kept].sort((one, other) => other.localeCompare(one, 'en', { numeric: true }));
  let now = text;
  for (const id of order) {
    const removed = removeNode(now, id);
    if (removed.refused === undefined) {
      now = removed.text;
    }
  }
  return now;
}

/* a node dropped from the Toolbox, or added from it without a drop: under the node that is selected where it can take
   another child, and as a root where nothing is selected */
export function addedFrom(host: ToolHost, box: AbmBox, { entry, at, item, picked }: Adding): string {
  const behavior = readBehavior(box.text);
  let made: Edited;
  if (at) {
    const stored = readRegistration(registrationOf(host, item).text).layout;
    const place = placeOfDrop(behavior, stored, at);
    if (!place) {
      host.problems.failed(item, NO_PLACE);
      return picked;
    }
    made = addNode(box.text, place.parent, place.index, entry);
  } else {
    const selected = nodeIdOf(picked.split(' ')[0] ?? '');
    const node = selected ? behavior.byId.get(selected) : undefined;
    made = addNode(box.text, node && takesAnotherChild(node) ? node.id : undefined, undefined, entry);
  }
  if (made.refused !== undefined) {
    host.problems.failed(item, made.refused);
    return picked;
  }
  box.text = made.text;
  return elementOf(made.id);
}

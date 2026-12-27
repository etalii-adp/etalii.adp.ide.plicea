/* The two edits of an agent behavior model that change its registration, as the standalone IDE makes them (etalii.adp
   definitions/diagrams/agent-behavior-modelling.md, "Interaction"): a node dropped where it was dragged, and Arrange.

   A drop moves the node's row to the height it was dropped at and, where it passed a sibling's middle, puts it at that
   sibling's place, its lines moving in the Markdown with everything under them; the stored positions of the row are
   renamed with the order, so that they follow their nodes, and every node of the row and beneath it is stored where it
   is drawn now, moved with the row. Both files change as one step. Arrange forgets every stored position: a behavior
   tree's layout is computed from the tree, and a drag is only a height kept beside it. Nothing here knows a page, a disk
   or Plicea. */
import { readBehavior } from './body';
import { moveNode } from './move-node';
import { arranged, dropOf, siblingsOf, type Corner } from './layout';
import { readRegistration, writeRegistration } from './registration';
import { nth, present } from '../../../../../core/platform/present';

/* what an edit of the registration made: the texts it changed, and the node it is about; or why it was refused */
export type Arranged =
  | {
      body?: string | undefined;
      registration: string;
      id: string;
      /* where the edit put every node it gave another place, from its place before */
      places?: Map<string, string> | undefined;
      refused?: undefined;
    }
  | { refused: string };

/* the place of the child at an index of a parent, or of a root */
const placeOf = (parent: string | undefined, index: number): string =>
  parent ? `${parent}.${index + 1}` : String(index + 1);
const within = (id: string, of: string): boolean => id === of || id.startsWith(of + '.');

/* a node dropped with its top-left at a point */
export function dropNode(body: string, registration: string | undefined, id: string, corner: Corner): Arranged {
  const read = readRegistration(registration);
  if (read.unreadable) {
    return { refused: `The registration beside this behavior model is not read: ${read.unreadable}` };
  }
  const behavior = readBehavior(body);
  const node = behavior.byId.get(id);
  if (!node) {
    return { refused: 'That node is no longer in this behavior model.' };
  }
  const corners = arranged(behavior, read.layout);
  const drop = dropOf(behavior, corners, id, corner);
  if (!drop || drop.nothing) {
    return { refused: 'That node is already there.' };
  }
  const count = siblingsOf(behavior, id).length;
  let text: string | undefined;
  let model = behavior;
  let stored = new Map(read.layout);
  let landed = id;
  let places: Map<string, string> | undefined;
  if (drop.from !== drop.to) {
    const moved = moveNode(body, id, node.parent, drop.to <= drop.from ? drop.to : drop.to + 1);
    if (moved.refused !== undefined) {
      return { refused: moved.refused };
    }
    text = moved.text;
    landed = moved.id;
    model = readBehavior(text);
    /* the stored positions of the row and beneath it follow their nodes to their new places */
    const order = [...Array(count).keys()].filter(index => index !== drop.from);
    order.splice(drop.to, 0, drop.from);
    const placed = (key: string): string => {
      for (let index = 0; index < order.length; index++) {
        const old = placeOf(node.parent, nth(order, index));
        if (within(key, old)) {
          return placeOf(node.parent, index) + key.slice(old.length);
        }
      }
      return key;
    };
    stored = new Map([...stored].map(([key, at]) => [placed(key), at]));
    places = new Map(behavior.nodes.map(one => [one.id, placed(one.id)]));
  }
  /* every node of the row and beneath it, where it is drawn now and moved with the row */
  const now = arranged(model, stored);
  const row = node.parent
    ? present(model.byId.get(node.parent), 'model.byId.get(node.parent)').children
    : model.roots.map(root => root.id);
  for (const one of model.nodes) {
    if (row.some(member => within(one.id, member))) {
      const at = present(now.get(one.id), 'now.get(one.id)');
      stored.set(one.id, { x: at.x, y: at.y + drop.dy });
    }
  }
  return { body: text, registration: writeRegistration(read, stored), id: landed, places };
}

/* Arrange: every stored position forgotten, so that the tree is drawn as it is computed */
export function arrange(body: string, registration: string | undefined): Arranged {
  const read = readRegistration(registration);
  if (!read.exists) {
    return { refused: 'This behavior model has no registration, so it has no dragged positions to forget.' };
  }
  if (read.unreadable) {
    return { refused: `The registration beside this behavior model is not read: ${read.unreadable}` };
  }
  if (!readBehavior(body).nodes.length) {
    return { refused: 'There is nothing to arrange until this behavior model has a node.' };
  }
  if (!read.layout.size) {
    return { refused: 'This behavior model is already arranged.' };
  }
  return { registration: writeRegistration(read, new Map()), id: '' };
}

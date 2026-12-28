/* Removes and moves the nodes of an agent behavior model in its text. */
import { type Edited, Lines, linksFollow, noNode, nodeOf, placesAfter, prefixFor, prefixOf, refused } from './edit';
import { childrenOf, keywordOfNode, readBehavior, whyNotKind } from './body';
import { type AbmNode, type Behavior, LINKS_LINE, columnOf, outdented } from './abm-shapes';
import { KIND_IDS, type KindId, familyOf } from './kinds';
import { nth, present } from '../../../../../core/platform/present';

/* takes a node away, with its notes and everything beneath it */
export function removeNode(text: string, id: string): Edited {
  const behavior = readBehavior(text);
  const node = nodeOf(behavior, id);
  if (!node) {
    return noNode(id);
  }
  const lines = new Lines(behavior, behavior.eol);
  lines.remove(node.line, node.end);
  const places = placesAfter(behavior, (_, find) => {
    const { list, at } = find(id);
    list.splice(at, 1);
  });
  return { text: linksFollow(lines.text(), behavior, places), id: node.parent ?? '' };
}

/* why a node cannot go under another; null where it can */
export function whyNotUnder(_behavior: Behavior, node: AbmNode, parent: AbmNode | undefined): string | null {
  if (!parent) {
    return null;
  }
  if (parent.id === node.id || parent.id.startsWith(node.id + '.')) {
    return 'A node cannot move beneath itself.';
  }
  const family = familyOf(parent.kind);
  if (family === 'leaf') {
    return `"${keywordOfNode(parent)}" holds no children.`;
  }
  if (family === 'decorator' && parent.children.length && node.parent !== parent.id) {
    return `"${keywordOfNode(parent)}" holds exactly one child, and already has it.`;
  }
  return null;
}

/* Moves a node with everything beneath it under another, or to the roots where none is named, before the child now at
   index there, or after the last where the index is past them or not given. The index counts the children as they are
   before the move, the node itself among them where it is one: one earlier is its index less one, one later its index
   and two. */
export function moveNode(text: string, id: string, parentId: string | undefined, index?: number): Edited {
  const behavior = readBehavior(text);
  const node = nodeOf(behavior, id);
  if (!node) {
    return noNode(id);
  }
  const parent = parentId === undefined ? undefined : nodeOf(behavior, parentId);
  if (parentId !== undefined && !parent) {
    return noNode(parentId);
  }
  const why = whyNotUnder(behavior, node, parent);
  if (why) {
    return refused(why);
  }
  const siblings = parent ? childrenOf(behavior, parent) : behavior.roots;
  const at = Math.max(0, Math.min(index ?? siblings.length, siblings.length));
  const current = node.parent === parent?.id ? siblings.findIndex(one => one.id === id) : -1;
  if (current >= 0 && (at === current || at === current + 1)) {
    return refused('That node is already there.');
  }
  const target =
    at < siblings.length
      ? nth(siblings, at).line
      : (parent?.end ?? nth(behavior.roots, behavior.roots.length - 1).end) + 1;
  /* the indentation it lands at: a sibling's other than itself, or the parent's text column */
  const neighbour = siblings.find(one => one.id !== id);
  const prefix = neighbour
    ? prefixFor(behavior, neighbour)
    : parent
      ? ' '.repeat(parent.content) + parent.marker + ' '
      : ' '.repeat(behavior.listIndent) + node.marker + ' ';
  const delta = columnOf(prefix) - node.indent;
  const moved: string[] = [];
  for (let line = node.line; line <= node.end; line++) {
    const written = nth(behavior.lines, line);
    if (line === node.line) {
      moved.push(prefix + written.slice(prefixOf(behavior, node).length));
    } else if (!written.trim()) {
      moved.push('');
    } else {
      moved.push(delta >= 0 ? ' '.repeat(delta) + written : outdented(written, -delta));
    }
  }
  const lines = new Lines(behavior, behavior.eol);
  if (target > node.end) {
    lines.insert(target, moved);
    lines.remove(node.line, node.end);
  } else {
    lines.remove(node.line, node.end);
    lines.insert(target, moved);
  }
  const places = placesAfter(behavior, (roots, find) => {
    const { list: from, at: was } = find(id);
    const shape = nth(from, was);
    const into = parent ? find(parent.id) : undefined;
    const list = into ? nth(into.list, into.at).kids : roots;
    /* where it goes, by the sibling it goes before, which is not itself */
    const before = at < siblings.length ? nth(siblings, at).id : undefined;
    from.splice(was, 1);
    const place = before ? list.findIndex(one => one.old === before) : list.length;
    list.splice(place < 0 ? list.length : place, 0, shape);
  });
  return { text: linksFollow(lines.text(), behavior, places), id: places.get(id) ?? id };
}

/* moves a node one place earlier or later among its siblings */
export function moveAmong(text: string, id: string, by: -1 | 1): Edited {
  const behavior = readBehavior(text);
  const node = nodeOf(behavior, id);
  if (!node) {
    return noNode(id);
  }
  const siblings = node.parent
    ? present(behavior.byId.get(node.parent), 'behavior.byId.get(node.parent)').children
    : behavior.roots.map(one => one.id);
  const at = siblings.indexOf(id);
  if (by < 0 && at === 0) {
    return refused('It is already the first of its siblings.');
  }
  if (by > 0 && at === siblings.length - 1) {
    return refused('It is already the last of its siblings.');
  }
  return moveNode(text, id, node.parent, by < 0 ? at - 1 : at + 2);
}

/* whether a line is the line of links */
export const isLinksLine = (line: string): boolean => LINKS_LINE.test(line.trim());

/* the kinds a node can become, for the children it has */
export const kindsFor = (node: AbmNode): KindId[] => KIND_IDS.filter(kind => !whyNotKind(node, kind));

/* The edits of an agent behavior model, spliced into its Markdown as the standalone IDE's writer splices them
   (etalii.adp definitions/diagrams/agent-behavior-modelling.md, "Interaction"): the lines a change touches, and none
   of the others. A node is one line, its notes the lines under it and its subtree one stretch of lines, so a rename
   rewrites one line, notes replace their own lines, a removal cuts the subtree's stretch and a move cuts it and puts it
   elsewhere, indented by the difference between the two places. New lines follow the file: a new child takes its first
   sibling's indentation and marker where it has siblings, and its parent's text column where it has none.

   A node is known by its place, so an edit that adds, takes away or moves nodes gives others another place; the line
   of links (body.ts) follows them, so that a node linked with an item of another document stays linked. Every edit
   answers the text it makes, or why it is refused, in the writer's words. Nothing here knows a page, a disk or
   Plicea's other parts. */
import {
  childrenOf,
  columnOf,
  keywordOfNode,
  LINKS_LINE,
  outdented,
  readBehavior,
  takesAnotherChild,
  whyNotKind,
  type AbmNode,
  type Behavior,
} from './body';
import { DEFAULT_ATTEMPTS, familyOf, isKind, KIND_IDS, keywordOf, kindOf, type KindId } from './kinds';
import { present } from '../../../../../core/platform/present';

/* what an edit made: the text, and the place of the node it is about now; or why it was refused */
export type Edited = { text: string; id: string; refused?: undefined } | { refused: string };

const refused = (why: string): Edited => ({ refused: why });

/* a label as one line: line breaks become spaces, and the ends are trimmed */
export const oneLine = (label: string): string =>
  label
    .replace(/\r/g, '')
    .split('\n')
    .map(part => part.trim())
    .filter(Boolean)
    .join(' ');

/* one item line: the prefix, then the keyword in bold with its colon, then the label */
const itemLine = (prefix: string, keyword: string, label: string): string =>
  (label ? `${prefix}**${keyword}:** ${label}` : `${prefix}**${keyword}:**`).trimEnd();

/* the item line's indentation and marker, as written: everything before its text */
function prefixOf(behavior: Behavior, node: AbmNode): string {
  const text = behavior.lines[node.line];
  let at = 0;
  while (at < text.length && (text[at] === ' ' || text[at] === '\t')) {
    at++;
  }
  at++;
  while (at < text.length && (text[at] === ' ' || text[at] === '\t')) {
    at++;
  }
  return text.slice(0, Math.min(at, text.length));
}
/* a sibling's prefix, with one space after the marker */
const prefixFor = (behavior: Behavior, sibling: AbmNode): string => prefixOf(behavior, sibling).trimEnd() + ' ';

/* The lines of a text as it is edited: each without its ending, and the ending each new line gets. Lines that were
   not touched are written back with the ending they had. */
class Lines {
  readonly raw: string[];
  constructor(
    behavior: Behavior,
    private readonly eol: string,
  ) {
    this.raw = [...behavior.raw];
  }
  private written(line: string): string {
    return this.eol === '\r\n' ? line + '\r' : line;
  }
  /* the index where a line appended to the file goes, the file then ending in a line break */
  end(): number {
    if (this.raw[this.raw.length - 1] !== '') {
      /* the last line had no ending: it gets the file's */
      this.raw[this.raw.length - 1] = this.written(this.raw[this.raw.length - 1]);
      this.raw.push('');
    }
    return this.raw.length - 1;
  }
  replace(from: number, to: number, lines: readonly string[]): void {
    this.raw.splice(from, to - from + 1, ...lines.map(line => this.written(line)));
  }
  insert(at: number, lines: readonly string[]): void {
    this.raw.splice(at, 0, ...lines.map(line => this.written(line)));
  }
  remove(from: number, to: number): void {
    this.raw.splice(from, to - from + 1);
  }
  text(): string {
    return this.raw.join('\n');
  }
}

/* ---- where nodes go: each edit's change of places, which the line of links follows -------------------------------- */

interface Shape {
  old: string;
  kids: Shape[];
}
type Reshape = (roots: Shape[], find: (id: string) => { list: Shape[]; at: number }) => void;

/* the places nodes have after an edit of the tree's shape, by the places they had */
function placesAfter(behavior: Behavior, reshape: Reshape): Map<string, string> {
  const shapeOf = (node: AbmNode): Shape => ({ old: node.id, kids: childrenOf(behavior, node).map(shapeOf) });
  const roots = behavior.roots.map(shapeOf);
  const find = (id: string): { list: Shape[]; at: number } => {
    const walk = (list: Shape[]): { list: Shape[]; at: number } | undefined => {
      for (let at = 0; at < list.length; at++) {
        if (list[at].old === id) {
          return { list, at };
        }
        const deeper = walk(list[at].kids);
        if (deeper) {
          return deeper;
        }
      }
      return undefined;
    };
    return walk(roots) ?? { list: roots, at: -1 };
  };
  reshape(roots, find);
  const places = new Map<string, string>();
  const number = (list: Shape[], above: string): void => {
    list.forEach((shape, at) => {
      const place = above ? `${above}.${at + 1}` : String(at + 1);
      if (shape.old) {
        places.set(shape.old, place);
      }
      number(shape.kids, place);
    });
  };
  number(roots, '');
  return places;
}

/* the line of links of a text, as it says the ids of the places given; none where no node is linked */
export function withLinks(text: string, links: ReadonlyMap<string, string>): string {
  const behavior = readBehavior(text);
  const lines = new Lines(behavior, behavior.eol);
  const sorted = [...links].sort(([one], [other]) => one.localeCompare(other, 'en', { numeric: true }));
  const said = sorted.length ? `<!-- links: ${sorted.map(([place, id]) => `${place}=${id}`).join(' ')} -->` : null;
  if (behavior.linksLine >= 0) {
    if (said) {
      lines.replace(behavior.linksLine, behavior.linksLine, [said]);
    } else {
      lines.remove(behavior.linksLine, behavior.linksLine);
      /* the blank line written before it goes with it */
      const before = behavior.linksLine - 1;
      if (before >= 0 && !behavior.lines[before].trim() && behavior.linksLine >= lines.raw.length - 1) {
        lines.remove(before, before);
      }
    }
  } else if (said) {
    const at = lines.end();
    lines.insert(at, behavior.lines[at - 1]?.trim() ? ['', said] : [said]);
  }
  return lines.text();
}

/* the text with its line of links following the nodes to their new places; a link of a node that is gone goes */
function linksFollow(text: string, before: Behavior, places: ReadonlyMap<string, string>): string {
  if (!before.links.size) {
    return text;
  }
  const moved = new Map<string, string>();
  for (const [place, id] of before.links) {
    const now = places.get(place);
    if (now) {
      moved.set(now, id);
    }
  }
  const same = moved.size === before.links.size && [...moved].every(([place, id]) => before.links.get(place) === id);
  return same ? text : withLinks(text, moved);
}

/* ---- the edits ---------------------------------------------------------------------------------------------------- */

const nodeOf = (behavior: Behavior, id: string): AbmNode | undefined => behavior.byId.get(id);
const noNode = (id: string): Edited => refused(`The behavior model has no node at ${id}.`);

/* sets a node's label, keeping its keyword as the author wrote it */
export function setLabel(text: string, id: string, label: string): Edited {
  const behavior = readBehavior(text);
  const node = nodeOf(behavior, id);
  if (!node) {
    return noNode(id);
  }
  const lines = new Lines(behavior, behavior.eol);
  const words = oneLine(label);
  const prefix = prefixOf(behavior, node);
  lines.replace(node.line, node.line, [
    node.keyword ? itemLine(prefix, node.keywordText, words) : (prefix + words).trimEnd(),
  ]);
  return { text: lines.text(), id };
}

/* changes a node's kind, refusing a kind that cannot hold the children it has; its label and notes stay */
export function setKind(text: string, id: string, kind: string, attempts?: number): Edited {
  const behavior = readBehavior(text);
  const node = nodeOf(behavior, id);
  if (!node) {
    return noNode(id);
  }
  if (!isKind(kind)) {
    return refused(`A behavior model has no \`${kind}\` node.`);
  }
  const count = kind === 'retry' ? (attempts ?? (node.kind === 'retry' ? node.attempts : DEFAULT_ATTEMPTS)) : 0;
  if (kind === 'retry' && count < 1) {
    return refused('A Retry allows at least one attempt.');
  }
  const why = whyNotKind(node, kind, count);
  if (why) {
    return refused(why);
  }
  const lines = new Lines(behavior, behavior.eol);
  lines.replace(node.line, node.line, [itemLine(prefixOf(behavior, node), keywordOf(kind, count), node.label)]);
  return { text: lines.text(), id };
}

/* sets the number of attempts of a Retry */
export function setAttempts(text: string, id: string, attempts: number): Edited {
  const node = readBehavior(text).byId.get(id);
  if (!node) {
    return noNode(id);
  }
  if (node.kind !== 'retry') {
    return refused(`Only a Retry has attempts, and this node is a ${kindOf(node.kind).menu}.`);
  }
  if (!Number.isInteger(attempts) || attempts < 1) {
    return refused(`'${attempts}' is not a number of attempts; a Retry allows at least 1.`);
  }
  return setKind(text, id, 'retry', attempts);
}

/* replaces a node's notes; empty notes take them away */
export function setNotes(text: string, id: string, notes: string): Edited {
  const behavior = readBehavior(text);
  const node = nodeOf(behavior, id);
  if (!node) {
    return noNode(id);
  }
  const indent = ' '.repeat(node.content);
  const written = notes
    .replace(/\r\n/g, '\n')
    .replace(/^\n+|(?<!\n)\n+$/g, '')
    .split('\n')
    .map(line => (line.trim() ? indent + line.trimEnd() : ''));
  const empty = written.every(line => !line);
  const lines = new Lines(behavior, behavior.eol);
  if (node.notesFrom >= 0) {
    if (empty) {
      lines.remove(node.notesFrom, node.notesTo);
    } else {
      lines.replace(node.notesFrom, node.notesTo, written);
    }
  } else if (!empty) {
    lines.insert(node.line + 1, written);
  }
  return { text: lines.text(), id };
}

/* Adds a node under a parent, or as a root where none is named, before the child now at index, or after the last
   where the index is past them or not given. */
export function addNode(
  text: string,
  parentId: string | undefined,
  index: number | undefined,
  kind: string,
  label?: string,
  attempts?: number,
): Edited {
  const behavior = readBehavior(text);
  if (!isKind(kind)) {
    return refused(`A behavior model has no \`${kind}\` node.`);
  }
  const count = kind === 'retry' ? (attempts && attempts >= 1 ? attempts : DEFAULT_ATTEMPTS) : 0;
  const keyword = keywordOf(kind, count);
  const words = oneLine(label ?? kindOf(kind).starting);
  const lines = new Lines(behavior, behavior.eol);
  let id: string;
  let reshape: Reshape;
  if (parentId === undefined) {
    const roots = behavior.roots;
    if (!roots.length) {
      const item = itemLine('- ', keyword, words);
      if (behavior.section !== undefined) {
        lines.insert(behavior.section + 1, ['', item]);
      } else {
        /* a file without a Behavior heading gets a Behavior section at its end, before its line of links */
        const at = behavior.linksLine >= 0 ? behavior.linksLine : lines.end();
        const opening = at > 0 && behavior.lines[at - 1]?.trim() ? [''] : [];
        lines.insert(at, [...opening, '## Behavior', '', item, ...(behavior.linksLine >= 0 ? [''] : [])]);
      }
      return { text: lines.text(), id: '1' };
    }
    const at = Math.max(0, Math.min(index ?? roots.length, roots.length));
    const line = at < roots.length ? roots[at].line : roots[roots.length - 1].end + 1;
    lines.insert(line, [itemLine(prefixFor(behavior, roots[0]), keyword, words)]);
    id = String(at + 1);
    reshape = list => void list.splice(at, 0, { old: '', kids: [] });
  } else {
    const parent = nodeOf(behavior, parentId);
    if (!parent) {
      return noNode(parentId);
    }
    if (!takesAnotherChild(parent)) {
      return refused(
        familyOf(parent.kind) === 'leaf'
          ? `"${keywordOfNode(parent)}" holds no children. Add the node under a Do in order, Try in order or Do together.`
          : `"${keywordOfNode(parent)}" holds exactly one child, and already has it.`,
      );
    }
    const children = childrenOf(behavior, parent);
    const at = Math.max(0, Math.min(index ?? children.length, children.length));
    const line = at < children.length ? children[at].line : parent.end + 1;
    const prefix = children.length
      ? prefixFor(behavior, children[0])
      : ' '.repeat(parent.content) + parent.marker + ' ';
    lines.insert(line, [itemLine(prefix, keyword, words)]);
    id = `${parent.id}.${at + 1}`;
    reshape = (_, find) => {
      const { list, at: place } = find(parent.id);
      list[place].kids.splice(at, 0, { old: '', kids: [] });
    };
  }
  return { text: linksFollow(lines.text(), behavior, placesAfter(behavior, reshape)), id };
}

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
    at < siblings.length ? siblings[at].line : (parent?.end ?? behavior.roots[behavior.roots.length - 1].end) + 1;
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
    const written = behavior.lines[line];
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
    const shape = from[was];
    const into = parent ? find(parent.id) : undefined;
    const list = into ? into.list[into.at].kids : roots;
    /* where it goes, by the sibling it goes before, which is not itself */
    const before = at < siblings.length ? siblings[at].id : undefined;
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

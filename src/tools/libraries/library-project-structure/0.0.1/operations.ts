/* What a person does to the canvas of a project's structure, with the Toolbox, the Properties, the keys, the menus and
   the pointer: each changes a document. The agent changes one with these as a person does, so nothing here reads a
   page. An element and an arrow are marked by their ids. */
import type { DeepReadonly, Point } from '../../../../core/client/portal/tool/kit';
import type {
  FigureElement,
  NoteElement,
  StructureDocument,
  StructureElement,
  StructureRelation,
  TypeElement,
} from './document';
import { newShortGuid } from '../../../../core/platform/ids';
import type { TypeForm } from './source';
import { shortName } from './source';
import type { Figure } from './definition';
import { figureOf, figureOfForm, PLAIN } from './figures/figures';
import { drop } from '../../../../core/platform/drop';

type Doc = StructureDocument;
type Read = DeepReadonly<Doc>;

/* the colours a note can have, as a note on every canvas */
export const NOTE_COLOURS = ['yellow', 'green', 'teal', 'blue', 'purple', 'red', 'orange'] as const;
/* how small and how large an element can be, and how large a new note is */
export const LEAST: Readonly<Record<StructureElement['is'], { width: number; height: number }>> = {
  type: { width: 90, height: 44 },
  figure: { width: 10, height: 6 },
  note: { width: 120, height: 72 },
};
export const MOST = 1200;
const NOTE = { width: 220, height: 150 } as const;
/* how large the box of a type is: its head, and a line for each member, of so many at most */
const TYPE = { width: 200, head: 50, line: 17, foot: 10, most: 8 } as const;

export const elementOf = (doc: Read, id: string): DeepReadonly<StructureElement> | undefined =>
  doc.elements.find(element => element.id === id);
export const relationOf = (doc: Read, id: string): DeepReadonly<StructureRelation> | undefined =>
  doc.relations.find(relation => relation.id === id);
/* the same, to change */
const element = (doc: Doc, id: string): StructureElement | undefined => doc.elements.find(one => one.id === id);
const relation = (doc: Doc, id: string): StructureRelation | undefined => doc.relations.find(one => one.id === id);

/* what an element is drawn as: the visual a person chose, or that of its form; a name nobody knows is a plain box */
export const drawnAs = (one: DeepReadonly<TypeElement | FigureElement>): Figure => {
  const named = one.figure ?? (one.is === 'type' ? figureOfForm(one.form) : PLAIN);
  return figureOf(named) ?? (figureOf(PLAIN) as Figure);
};
/* what an element is called, as the Properties, the agent and Link name it */
export function calledOf(one: DeepReadonly<StructureElement>): string {
  if (one.is === 'type') {
    return shortName(one.type);
  }
  if (one.is === 'figure') {
    return one.label || drawnAs(one).name;
  }
  const line = one.text.split('\n').find(text => text.trim());
  return line ? line.replace(/^[#>\-*\s[\]x]+/, '').slice(0, 60) : 'Note';
}

const within = (value: number, least: number): number => Math.round(Math.min(MOST, Math.max(least, value)));
/* a size an element of a sort may have, in whole numbers */
export const sized = (
  is: StructureElement['is'],
  width: number,
  height: number,
): { width: number; height: number } => ({
  width: within(width, LEAST[is].width),
  height: within(height, LEAST[is].height),
});

/* the room a new element is given among the others: that of a type of a few members, and a margin around it */
const ROOM = { width: 200, height: 130 } as const;
const MARGIN = 20;
/* where a new element goes that is given no place: right of the one that is marked, as far down as it takes to be on
   no other, and else under everything */
export function placeForNew(doc: Read, picked?: string): Point {
  const near = picked ? elementOf(doc, picked) : undefined;
  if (near) {
    const at = { x: near.x + near.width + 80, y: near.y };
    const beside = doc.elements
      .filter(one => one.x < at.x + ROOM.width + MARGIN && one.x + one.width > at.x - MARGIN)
      .sort((a, b) => a.y - b.y);
    for (const one of beside) {
      if (one.y < at.y + ROOM.height + MARGIN && one.y + one.height > at.y - MARGIN) {
        at.y = one.y + one.height + 2 * MARGIN;
      }
    }
    return at;
  }
  return doc.elements.length
    ? { x: 0, y: Math.max(...doc.elements.map(one => one.y + one.height)) + 60 }
    : { x: 0, y: 0 };
}
/* puts an element on the canvas with its top left corner at a place, and answers its id */
function put(
  doc: Doc,
  at: Point,
  made: {
    [K in StructureElement['is']]: Omit<Extract<StructureElement, { is: K }>, 'id' | 'x' | 'y'>;
  }[StructureElement['is']],
): string {
  const id = newShortGuid();
  doc.elements.push({ id, x: Math.round(at.x), y: Math.round(at.y), ...made });
  return id;
}

/* a type as it is put on the canvas */
export interface AddedDeclaration {
  readonly fullName: string;
  readonly form: TypeForm;
  readonly file: string;
  readonly members: readonly string[];
}
export const typeSize = (members: number): { width: number; height: number } => ({
  width: TYPE.width,
  height: TYPE.head + (members ? Math.min(members, TYPE.most) * TYPE.line + TYPE.foot : 0),
});
/* how many lines of members the box of a type has room for */
export const memberLines = (height: number): number =>
  Math.max(0, Math.floor((height - TYPE.head - TYPE.foot) / TYPE.line));
/* Adds a type: one that is on the canvas already may be there again, as a large canvas shows it at two places. */
export const addType = (doc: Doc, at: Point, type: AddedDeclaration): string =>
  put(doc, at, {
    is: 'type',
    type: type.fullName,
    form: type.form,
    file: type.file,
    ...typeSize(type.members.length),
  });
/* Adds a figure of a name at a place, with its label, and says its id; nothing where there is no such figure. */
export function addFigure(doc: Doc, at: Point, name: string, label?: string): string {
  const figure = figureOf(name);
  if (!figure) {
    return '';
  }
  return put(doc, at, {
    is: 'figure',
    figure: name,
    label: label ?? figure.says ?? figure.name,
    width: figure.width,
    height: figure.height,
  });
}
export const addNote = (
  doc: Doc,
  at: Point,
  made: { text?: string; of?: string | undefined; colour?: string | undefined; author?: string; addedAt?: Date } = {},
): string =>
  put(doc, at, {
    is: 'note',
    text: made.text ?? '',
    ...(made.of ? { of: made.of } : {}),
    colour: made.colour ?? NOTE_COLOURS[0],
    ...NOTE,
    ...(made.author ? { author: made.author } : {}),
    addedAt: (made.addedAt ?? new Date()).toISOString(),
  });

/* moves an element by as far as it was dragged */
export function moveElement(doc: Doc, id: string, dx: number, dy: number): void {
  const one = element(doc, id);
  if (one) {
    one.x = Math.round(one.x + dx);
    one.y = Math.round(one.y + dy);
  }
}
/* Gives an element another width and height. */
export function resizeElement(doc: Doc, id: string, width: number, height: number): void {
  const one = element(doc, id);
  if (one) {
    Object.assign(one, sized(one.is, width, height));
  }
}
/* changes what is given of a note: its text, colour, place or size */
export function changeNote(
  doc: Doc,
  id: string,
  what: Partial<Pick<NoteElement, 'text' | 'colour' | 'x' | 'y' | 'width' | 'height'>>,
): void {
  const note = element(doc, id);
  if (note?.is !== 'note') {
    return;
  }
  if (what.text !== undefined) {
    note.text = what.text.replace(/\r\n?/g, '\n');
  }
  note.colour = what.colour ?? note.colour;
  note.x = Math.round(what.x ?? note.x);
  note.y = Math.round(what.y ?? note.y);
  Object.assign(note, sized('note', what.width ?? note.width, what.height ?? note.height));
}
/* Shows a type or a figure as another figure, at its own middle and as large as that figure is dropped; a type with
   none is shown as its form again, with a line for each of its members. An arrow at an anchor the new figure does not
   have finds its side by itself. */
export function showAs(doc: Doc, id: string, name: string | undefined, members = 0): void {
  const one = element(doc, id);
  if (!one || one.is === 'note' || (name !== undefined && !figureOf(name))) {
    return;
  }
  const before = drawnAs(one);
  if (one.is === 'type') {
    if (name === undefined || name === figureOfForm(one.form)) {
      delete one.figure;
    } else {
      one.figure = name;
    }
  } else {
    if (name === undefined) {
      return;
    }
    /* what still says the name of the figure it was says that of the one it is */
    if (one.label === (before.says ?? before.name)) {
      const next = figureOf(name) as Figure;
      one.label = next.says ?? next.name;
    }
    one.figure = name;
  }
  const now = drawnAs(one);
  if (now === before) {
    return;
  }
  const size = one.is === 'type' && now.holds ? typeSize(members) : now;
  one.x = Math.round(one.x + (one.width - size.width) / 2);
  one.y = Math.round(one.y + (one.height - size.height) / 2);
  one.width = size.width;
  one.height = size.height;
  const anchors = new Set(now.anchors.map(anchor => anchor.id));
  for (const arrow of doc.relations) {
    if (arrow.from === id && arrow.fromAnchor && !anchors.has(arrow.fromAnchor)) {
      delete arrow.fromAnchor;
    }
    if (arrow.to === id && arrow.toAnchor && !anchors.has(arrow.toAnchor)) {
      delete arrow.toAnchor;
    }
  }
}
/* what a figure or an arrow says, typed in */
export function relabel(doc: Doc, id: string, text: string): void {
  const one = element(doc, id);
  if (one?.is === 'figure') {
    one.label = text.trim();
    return;
  }
  const arrow = relation(doc, id);
  if (arrow && text.trim()) {
    arrow.label = text.trim();
  } else if (arrow) {
    delete arrow.label;
  }
}

/* an end of an arrow: the element it is at, and the anchor of it where one was chosen */
export interface End {
  readonly id: string;
  readonly anchor?: string | undefined;
}
/* the anchors of an element, by their ids: a note has its four sides */
export const anchorIds = (one: DeepReadonly<StructureElement>): readonly string[] =>
  one.is === 'note' ? ['top', 'right', 'bottom', 'left'] : drawnAs(one).anchors.map(anchor => anchor.id);
/* Why an arrow cannot lead from one end to another; nothing where it can. */
export function whyNotRelation(doc: Read, from: End, to: End): string | null {
  if (from.id === to.id) {
    return 'An arrow leads from one element to another, not to itself.';
  }
  for (const end of [from, to]) {
    const one = elementOf(doc, end.id);
    if (!one) {
      return 'Both ends of an arrow must be on this canvas.';
    }
    if (end.anchor && !anchorIds(one).includes(end.anchor)) {
      return `"${calledOf(one)}" has no anchor "${end.anchor}": it has ${anchorIds(one).join(', ')}.`;
    }
  }
  return null;
}
const same = (one: DeepReadonly<StructureRelation>, from: End, to: End): boolean =>
  one.from === from.id && one.to === to.id && one.fromAnchor === from.anchor && one.toAnchor === to.anchor;
/* Draws an arrow and answers its id: the one there is already where the same two ends have one. */
export function addRelation(doc: Doc, from: End, to: End, label?: string): string {
  if (whyNotRelation(doc, from, to)) {
    return '';
  }
  const there = doc.relations.find(one => same(one, from, to));
  if (there) {
    return there.id;
  }
  const id = newShortGuid();
  doc.relations.push({
    id,
    from: from.id,
    to: to.id,
    ...(from.anchor ? { fromAnchor: from.anchor } : {}),
    ...(to.anchor ? { toAnchor: to.anchor } : {}),
    ...(label ? { label } : {}),
  });
  return id;
}
/* leads one end of an arrow to another element, or to another anchor of the same */
export function reconnect(doc: Doc, id: string, which: 'from' | 'to', end: End): void {
  const arrow = relation(doc, id);
  if (!arrow) {
    return;
  }
  const other: End =
    which === 'from' ? { id: arrow.to, anchor: arrow.toAnchor } : { id: arrow.from, anchor: arrow.fromAnchor };
  if (whyNotRelation(doc, which === 'from' ? end : other, which === 'from' ? other : end)) {
    return;
  }
  arrow[which] = end.id;
  const key = which === 'from' ? 'fromAnchor' : 'toAnchor';
  if (end.anchor) {
    arrow[key] = end.anchor;
  } else {
    drop(arrow, key);
  }
}
/* Turns an arrow round, so that it goes from where it went to. */
export function turn(doc: Doc, id: string): void {
  const arrow = relation(doc, id);
  if (!arrow) {
    return;
  }
  const { from, to, fromAnchor, toAnchor } = arrow;
  Object.assign(arrow, { from: to, to: from });
  delete arrow.fromAnchor;
  delete arrow.toAnchor;
  Object.assign(arrow, toAnchor ? { fromAnchor: toAnchor } : {}, fromAnchor ? { toAnchor: fromAnchor } : {});
}

/* the arrows from or to an element */
export const attached = (doc: Read, id: string): Array<DeepReadonly<StructureRelation>> =>
  doc.relations.filter(one => one.from === id || one.to === id);
/* takes elements and arrows away, by their ids, and with an element every arrow from or to it */
export function removeAll(doc: Doc, ids: readonly string[]): void {
  const going = new Set(ids);
  doc.elements = doc.elements.filter(one => !going.has(one.id));
  doc.relations = doc.relations.filter(one => !going.has(one.id) && !going.has(one.from) && !going.has(one.to));
}
/* everything on the canvas, as Select All selects it */
export const allOf = (doc: Read): string[] => [...doc.elements, ...doc.relations].map(one => one.id);

/* What is wrong with a canvas in itself: an id that is held twice, a figure nobody knows, and an arrow that leads from
   or to nothing, to itself or to an anchor that is not there. Each is a warning at what it is about, as the rest still
   draws. */
export interface Finding {
  readonly id: string;
  readonly message: string;
}
/* The findings of a project structure: ids that are missing or twice, and relations that lead nowhere. */
export function findingsOf(doc: Read): Finding[] {
  const found: Finding[] = [];
  const seen = new Set<string>();
  for (const one of [...doc.elements, ...doc.relations]) {
    if (!one.id || seen.has(one.id)) {
      found.push({
        id: one.id,
        message: one.id
          ? `The id "${one.id}" is used more than once, so an arrow to it may lead to the wrong element.`
          : 'An element or arrow has no id, so nothing can select or link it.',
      });
    }
    seen.add(one.id);
  }
  for (const one of doc.elements) {
    if (one.is !== 'note' && one.figure !== undefined && !figureOf(one.figure)) {
      found.push({
        id: one.id,
        message: `"${calledOf(one)}" is shown as "${one.figure}", which is no figure of this tool: it is drawn as a plain box.`,
      });
    }
  }
  for (const one of doc.relations) {
    const why = whyNotRelation(doc, { id: one.from, anchor: one.fromAnchor }, { id: one.to, anchor: one.toAnchor });
    if (why) {
      found.push({ id: one.id, message: `An arrow is wrong${one.label ? ` ("${one.label}")` : ''}. ${why}` });
    }
  }
  return found;
}

/* what is said of a type its source no longer has, by the canvas and by the check of its file (service/checks/checks.ts):
   in the same words, so that the Problems list it once */
export const missingSaid = (type: string, file: string): string =>
  `${file} does not declare "${type}" any more: it was renamed, moved or removed.`;

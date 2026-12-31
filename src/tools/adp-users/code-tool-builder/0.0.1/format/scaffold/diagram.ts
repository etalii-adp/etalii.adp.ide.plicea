/* The code a new diagram starts with: a document of things and the relations between them, a canvas on which they are
   dragged, related and selected as on every canvas of Plicea, and the parts every tool has of them. */
import type { Texts } from '../work';
import { STYLE, TEMPLATE, VIEW } from './diagram-page';

const DOCUMENT = `/* What @NAME@ keeps of an item: the things on its canvas, each with its place, and the relations between them. */
export interface Thing {
  id: string;
  name: string;
  about?: string;
  x: number;
  y: number;
}
export interface Relation {
  id: string;
  from: string;
  to: string;
  says?: string;
}
export interface ToolDocument {
  things: Thing[];
  relations: Relation[];
}

export const emptyDocument = (): ToolDocument => ({ things: [], relations: [] });

export const isToolDocument = (value: unknown): value is ToolDocument =>
  typeof value === 'object' &&
  value !== null &&
  Array.isArray((value as ToolDocument).things) &&
  Array.isArray((value as ToolDocument).relations);
`;

const EDITS = `/* What changes a document of @NAME@: the canvas and the agent make every change with these, so that both do the same. */
import { newShortGuid } from @'../../../../../core/platform/ids';
import type { Relation, Thing, ToolDocument } from @'../document';

/** How large a thing is drawn. */
export const SIZE = { width: 160, height: 56 } as const;
const GAP = 48;
/* how many things stand beside each other where nobody says their place */
const ACROSS = 4;

/* the first place of a grid that no thing covers */
function freePlace(doc: ToolDocument): { x: number; y: number } {
  for (let at = 0; ; at++) {
    const x = GAP + (at % ACROSS) * (SIZE.width + GAP);
    const y = GAP + Math.floor(at / ACROSS) * (SIZE.height + GAP);
    if (!doc.things.some(one => Math.abs(one.x - x) < SIZE.width && Math.abs(one.y - y) < SIZE.height)) {
      return { x, y };
    }
  }
}

/** Adds a thing, at a free place where none is given, and answers it. */
export function addThing(
  doc: ToolDocument,
  name: string,
  more: { about?: string; at?: { x: number; y: number }; id?: string } = {},
): Thing {
  const { x, y } = more.at ?? freePlace(doc);
  const thing: Thing = {
    id: more.id ?? newShortGuid(),
    name: name.trim() || 'New thing',
    ...(more.about?.trim() ? { about: more.about.trim() } : {}),
    x: Math.max(0, Math.round(x)),
    y: Math.max(0, Math.round(y)),
  };
  doc.things.push(thing);
  return thing;
}
/** Changes what is said of a thing, or where it stands. */
export function setThing(
  doc: ToolDocument,
  id: string,
  change: { name?: string; about?: string; x?: number | undefined; y?: number | undefined },
): void {
  const thing = doc.things.find(one => one.id === id);
  if (!thing) {
    return;
  }
  thing.name = change.name?.trim() || thing.name;
  if (change.about !== undefined) {
    if (change.about.trim()) {
      thing.about = change.about.trim();
    } else {
      delete thing.about;
    }
  }
  thing.x = Math.max(0, Math.round(change.x ?? thing.x));
  thing.y = Math.max(0, Math.round(change.y ?? thing.y));
}
/** Removes a thing with its relations. */
export function removeThing(doc: ToolDocument, id: string): void {
  doc.things = doc.things.filter(one => one.id !== id);
  doc.relations = doc.relations.filter(one => one.from !== id && one.to !== id);
}
/** Relates a thing to another; the relation that is there already is given what this one says. */
export function relate(doc: ToolDocument, from: string, to: string, says?: string): Relation | undefined {
  if (from === to || !doc.things.some(one => one.id === from) || !doc.things.some(one => one.id === to)) {
    return undefined;
  }
  let relation = doc.relations.find(one => one.from === from && one.to === to);
  if (!relation) {
    relation = { id: newShortGuid(), from, to };
    doc.relations.push(relation);
  }
  if (says?.trim()) {
    relation.says = says.trim();
  }
  return relation;
}
/** Takes the relation between two things away. */
export function unrelate(doc: ToolDocument, from: string, to: string): void {
  doc.relations = doc.relations.filter(one => one.from !== from || one.to !== to);
}
`;

const FINDINGS = `/* What is wrong with a document of @NAME@: what keeps the tool from reading it, and what a person has to put right. */
import {
  document as documentOf,
  first,
  list,
  maybe,
  needed,
  number,
  object,
  text,
} from @'../../../../../core/platform/client/reading';
import type { ToolDocument } from @'../document';

const thing = object((held, at) =>
  first(
    needed(held.id, at + '.id', text),
    needed(held.name, at + '.name', text),
    maybe(held.about, at + '.about', text),
    needed(held.x, at + '.x', number),
    needed(held.y, at + '.y', number),
  ),
);
const relation = object((held, at) =>
  first(
    needed(held.id, at + '.id', text),
    needed(held.from, at + '.from', text),
    needed(held.to, at + '.to', text),
    maybe(held.says, at + '.says', text),
  ),
);
/** What keeps the tool from reading a document, or nothing. */
export const readsDocument = documentOf(held =>
  first(needed(held.things, 'things', list(thing)), needed(held.relations, 'relations', list(relation))),
);

/** What is wrong with a document that can be read, each in a sentence. */
export function findingsOf(doc: ToolDocument): string[] {
  const names = new Map(doc.things.map(one => [one.id, one.name]));
  const found: string[] = [];
  if (names.size < doc.things.length) {
    found.push('Two things have the same id.');
  }
  for (const { from, to } of doc.relations) {
    for (const end of [from, to]) {
      if (!names.has(end)) {
        found.push('A relation of "' + (names.get(end === from ? to : from) ?? '?') + '" names a thing that is not there.');
      }
    }
  }
  return found;
}
`;

const STARTER = `/* What a new item of @NAME@ starts with: a small diagram that shows what the tool is for where a person adds it, and an
   empty one where the agent adds it, to fill it itself. */
import { emptyDocument, type ToolDocument } from @'../document';
import { addThing, relate } from @'../format/edits';

export const newExampleFile = (_name: string): ToolDocument => {
  const doc = emptyDocument();
  const one = addThing(doc, 'First thing', { at: { x: 60, y: 60 } });
  const other = addThing(doc, 'Second thing', { at: { x: 320, y: 160 } });
  relate(doc, one.id, other.id, 'leads to');
  return doc;
};
export const newEmptyFile = (_name: string): ToolDocument => emptyDocument();
`;

/** The files of a diagram that are its own; its agent, sharing and tests are in diagram-service.ts. */
export const DIAGRAM: Texts = {
  'document.ts': DOCUMENT,
  'format/edits.ts': EDITS,
  'format/findings.ts': FINDINGS,
  'disk/starter.ts': STARTER,
  'client/opened.ts': VIEW,
  'client/opened.tsx': TEMPLATE,
  'client/view.css': STYLE,
};

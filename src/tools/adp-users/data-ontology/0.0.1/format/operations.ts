/* What changes an ontology model, as plain functions: the diagram on the page, the Toolbox, the Properties and the
   agent's functions make every change with these, so that all of them do the same. An element is an entity type
   (t.<id>), an attribute of one (a.<id>.<its place>) or a relation (r.<its place>). */
import { drop } from '../../../../../core/platform/drop';
import { newShortGuid } from '../../../../../core/platform/ids';
import { nonEmpty, nth, present } from '../../../../../core/platform/present';
import type { DeepReadonly } from '../../../../../core/platform/shapes';
import type { Entity, OntologyDocument } from '../document';
import { placesOf, type Place } from './places';

export const typeElement = (id: string): string => `t.${id}`;
export const attributeElement = (id: string, at: number): string => `a.${id}.${at}`;
export const relationElement = (at: number): string => `r.${at}`;

/** An element, as what it names in a model; undefined where it names nothing there. */
export type Named =
  | { readonly what: 'type'; readonly id: string }
  | { readonly what: 'attribute'; readonly id: string; readonly at: number }
  | { readonly what: 'relation'; readonly at: number };
/** What an element names in a model, where it is there. */
export function namedBy(doc: DeepReadonly<OntologyDocument>, element: string): Named | undefined {
  const [sort, one = '', place] = element.split('.');
  const type = Object.hasOwn(doc.entities, one) ? doc.entities[one] : undefined;
  if (sort === 't' && type) {
    return { what: 'type', id: one };
  }
  if (sort === 'a' && type?.attrs[Number(place)] !== undefined) {
    return { what: 'attribute', id: one, at: Number(place) };
  }
  return sort === 'r' && doc.relations[Number(one)] ? { what: 'relation', at: Number(one) } : undefined;
}
/** The entity type an element is or belongs to, by its id. */
export const typeOf = (doc: DeepReadonly<OntologyDocument>, element: string): string | undefined => {
  const named = namedBy(doc, element);
  return named?.what === 'relation' ? undefined : named?.id;
};

export interface Attribute {
  readonly name: string;
  readonly type: string;
  readonly required: boolean;
}
const splitAttribute = (attribute: string): [name: string, type: string] => {
  const at = attribute.indexOf(':');
  return at < 0 ? [attribute.trim(), 'text'] : [attribute.slice(0, at).trim(), attribute.slice(at + 1).trim()];
};
const requiredOf = (type: DeepReadonly<Entity>): boolean[] => type.attrs.map((_, at) => type.req?.[at] ?? at < 2);
/** The attributes of an entity type, each with its name, its type and whether it is required. */
export function attributesOf(type: DeepReadonly<Entity>): Attribute[] {
  const required = requiredOf(type);
  return type.attrs.map((attribute, at) => {
    const [name, of] = splitAttribute(attribute);
    return { name, type: of, required: nth(required, at) };
  });
}

/** Every element, with what it is known by once somebody else changed the model. */
export const elementsOf = (doc: DeepReadonly<OntologyDocument>): Array<[element: string, known: string]> => [
  ...Object.entries(doc.entities).flatMap(([id, type]): Array<[string, string]> => [
    [typeElement(id), `t ${id}`],
    ...attributesOf(type).map(({ name }, at): [string, string] => [attributeElement(id, at), `a ${id} ${name}`]),
  ]),
  ...doc.relations.map((relation, at): [string, string] => [relationElement(at), `r ${relation.join(' ')}`]),
];

/* a name none of these has yet: the name itself, or with the first number that makes it one of its own */
function freeName(name: string, taken: readonly string[]): string {
  let free = name;
  for (let count = 2; taken.includes(free); count++) {
    free = `${name}${count}`;
  }
  return free;
}
const whole = ({ x, y }: Place): Place => ({ x: Math.max(0, Math.round(x)), y: Math.max(0, Math.round(y)) });

/** Adds an entity type, at a place or under the others, and answers its id. */
export function addType(doc: OntologyDocument, says: { name?: string; at?: Place } = {}): string {
  const id = newShortGuid();
  const names = Object.values(doc.entities).map(type => type.name);
  const type: Entity = { name: nonEmpty(says.name?.trim()) ?? freeName('NewType', names), attrs: [] };
  doc.entities[id] = type;
  Object.assign(type, whole(says.at ?? present(placesOf(doc).get(id), 'the place of a new entity type')));
  return id;
}
export const typeIn = (doc: OntologyDocument, id: string): Entity =>
  present(Object.hasOwn(doc.entities, id) ? doc.entities[id] : undefined, `entity type ${id}`);
/** Says something else of an entity type, and leaves what is not given as it is; '' for definedIn makes it one of this
    model. */
export function setType(
  doc: OntologyDocument,
  id: string,
  change: { name?: string | undefined; definedIn?: string | undefined; at?: Place },
): void {
  const type = typeIn(doc, id);
  type.name = nonEmpty(change.name?.trim()) ?? type.name;
  if (change.definedIn) {
    type.ext = change.definedIn;
  } else if (change.definedIn === '') {
    drop(type, 'ext');
  }
  if (change.at) {
    Object.assign(type, whole(change.at));
  }
}

/** Adds an attribute to an entity type and answers its place. */
export function addAttribute(
  doc: OntologyDocument,
  id: string,
  { name, type: of, required = false }: { name?: string; type: string; required?: boolean },
): number {
  const type = typeIn(doc, id);
  const names = attributesOf(type).map(one => one.name);
  type.req = [...requiredOf(type), required];
  return type.attrs.push(`${nonEmpty(name?.trim()) ?? freeName('newAttribute', names)}: ${of}`) - 1;
}
/** Changes an attribute, and leaves what is not given as it is. */
export function setAttribute(
  doc: OntologyDocument,
  id: string,
  at: number,
  change: { name?: string | undefined; type?: string | undefined; required?: boolean | undefined },
): void {
  const type = typeIn(doc, id);
  const was = nth(attributesOf(type), at);
  /* a colon parts the name of an attribute from its type in the file */
  const name = nonEmpty(change.name?.replaceAll(':', ' ').trim()) ?? was.name;
  type.attrs[at] = `${name}: ${nonEmpty(change.type?.trim()) ?? was.type}`;
  const { required } = change;
  if (required !== undefined) {
    type.req = requiredOf(type).map((one, place) => (place === at ? required : one));
  }
}
/** Puts an attribute at another place among those of its entity type. */
export function moveAttribute(doc: OntologyDocument, id: string, from: number, to: number): void {
  const type = typeIn(doc, id);
  const required = requiredOf(type);
  type.attrs.splice(to, 0, ...type.attrs.splice(from, 1));
  required.splice(to, 0, ...required.splice(from, 1));
  type.req = required;
}

/** What a relation is called until a person calls it something. */
export const NEW_RELATION = 'relatesTo';
/** Relates one entity type to another, or changes the relation that was there; answers its place. The same relation a
    second time is not made: undefined. */
export function relate(
  doc: OntologyDocument,
  from: string,
  to: string,
  label: string,
  was?: number,
): number | undefined {
  const there = doc.relations.some(
    (one, at) => at !== was && one[0] === from && one[1] === to && one[2] === label.trim(),
  );
  if (there || !Object.hasOwn(doc.entities, from) || !Object.hasOwn(doc.entities, to)) {
    return undefined;
  }
  if (was !== undefined) {
    doc.relations[was] = [from, to, label.trim()];
    return was;
  }
  return doc.relations.push([from, to, label.trim()]) - 1;
}

/** Takes elements away: an entity type with the relations it is in, an attribute, a relation. */
export function removeElements(doc: OntologyDocument, elements: readonly string[]): void {
  const gone = new Set(elements);
  doc.relations = doc.relations.filter(
    ([from, to], at) => !gone.has(relationElement(at)) && !gone.has(typeElement(from)) && !gone.has(typeElement(to)),
  );
  for (const [id, type] of Object.entries(doc.entities)) {
    if (gone.has(typeElement(id))) {
      drop(doc.entities, id);
      continue;
    }
    const stays = type.attrs.map((_, at) => !gone.has(attributeElement(id, at)));
    if (stays.includes(false)) {
      type.req = requiredOf(type).filter((_, at) => stays[at]);
      type.attrs = type.attrs.filter((_, at) => stays[at]);
    }
  }
}

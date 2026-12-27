/* The entities of an ontology and how they hang together: their parents, instances and where they are used. */
import {
  CHARACTERISTICS,
  DISJOINT_WITH,
  EQUIVALENT_CLASS,
  type Entity,
  type EntitySort,
  ITEM,
  LABEL,
  type Ontology,
  RDF_NS,
  SUB_CLASS,
  SUB_PROPERTY,
  THING,
  XSD_NS,
  isIri,
  isReserved,
} from './owl';
import { type Literal, RDF_TYPE, type Term, type Triple, termKey } from '../format/turtle';
import { DC, OWL, RDFS, SKOS } from '../format/write';
import { nonEmpty } from '../../../../../core/platform/present';

/* the triples of a subject */
export const ownOf = (ontology: Ontology, subject: Term | string): readonly Triple[] =>
  ontology.of.get(typeof subject === 'string' ? `<${subject}` : termKey(subject)) ?? [];

/* the objects of a subject by one predicate */
export const objectsOf = (ontology: Ontology, subject: Term | string, predicate: string): Term[] =>
  ownOf(ontology, subject)
    .filter(one => one.p === predicate)
    .map(one => one.o);

/* the IRIs among them, and the blank nodes (class expressions) */
export const namedOf = (terms: readonly Term[]): string[] => terms.filter(isIri).map(one => one.v);
export const unnamedOf = (terms: readonly Term[]): Term[] => terms.filter(one => one.t === 'blank');

/** The entities of one sort, by the name they show, in the order a person reads them. */
export function entitiesOf(ontology: Ontology, sort: EntitySort): Entity[] {
  return [...ontology.entities.values()]
    .filter(one => one.sorts.has(sort) && one.iri !== ITEM)
    .sort((one, other) => shownName(ontology, one.iri).localeCompare(shownName(ontology, other.iri)));
}

/* what an entity shows by: its label in English or without a language, else any label, else its short name */
export function shownName(ontology: Ontology, value: string): string {
  const labels = objectsOf(ontology, value, LABEL).filter((one): one is Literal => one.t === 'literal');
  const label =
    labels.find(one => !one.lang || one.lang === 'en' || one.lang.startsWith('en-')) ??
    (labels.length ? labels[0] : undefined);
  return nonEmpty(label?.v) ?? shortName(ontology, value);
}

/** An IRI by its prefixed name where a prefix of the ontology gives one, else by what follows its last # or /. */
export function shortName(ontology: Ontology, value: string): string {
  for (const [name, space] of Object.entries(ontology.turtle.prefixes)) {
    if (space && value.startsWith(space) && value.length > space.length) {
      const local = value.slice(space.length);
      if (!/[\s#/]/.test(local)) {
        return name ? `${name}:${local}` : local;
      }
    }
  }
  for (const [name, space] of [
    ['owl', OWL],
    ['rdfs', RDFS],
    ['rdf', RDF_NS],
    ['xsd', XSD_NS],
    ['skos', SKOS],
    ['dcterms', DC],
  ] as const) {
    if (value.startsWith(space)) {
      return `${name}:${value.slice(space.length)}`;
    }
  }
  /* an entity of the ontology by its local name; any other IRI, as a licence or an import, whole */
  return ontology.entities.has(value) ? (/(?<![^#/])[^#/]+$/.exec(value.replace(/[#/]$/, ''))?.[0] ?? value) : value;
}

/* the sorts of property and of class, which a hierarchy is shown of */
export const PARENT_OF: Readonly<Partial<Record<EntitySort, string>>> = {
  class: SUB_CLASS,
  objectProperty: SUB_PROPERTY,
  dataProperty: SUB_PROPERTY,
  annotationProperty: SUB_PROPERTY,
};

/** The named parents of an entity of a sort that has a hierarchy, among the entities of that sort. */
export function parentsOf(ontology: Ontology, value: string, sort: EntitySort): string[] {
  const by = PARENT_OF[sort];
  if (!by) {
    return [];
  }
  return namedOf(objectsOf(ontology, value, by)).filter(
    parent => parent !== value && (ontology.entities.get(parent)?.sorts.has(sort) ?? false),
  );
}
/** The named children of an entity: those of its sort whose parent it is. */
export function childrenOf(ontology: Ontology, value: string, sort: EntitySort): Entity[] {
  return entitiesOf(ontology, sort).filter(one => parentsOf(ontology, one.iri, sort).includes(value));
}
/** The entities of a sort at the top of its hierarchy: those without a parent of their sort. */
export function rootsOf(ontology: Ontology, sort: EntitySort): Entity[] {
  return entitiesOf(ontology, sort).filter(one => !parentsOf(ontology, one.iri, sort).length);
}
/** The names of the entities above an entity, from the top, along its first parents: where Link says it is. */
export function pathOf(ontology: Ontology, value: string, sort: EntitySort): string[] {
  const path: string[] = [];
  const seen = new Set([value]);
  for (let parent = parentsOf(ontology, value, sort)[0]; parent && !seen.has(parent);) {
    seen.add(parent);
    path.unshift(shownName(ontology, parent));
    parent = parentsOf(ontology, parent, sort)[0];
  }
  return path;
}

/** The individuals a class has: those typed by it. */
export const instancesOf = (ontology: Ontology, value: string): string[] =>
  ontology.triples
    .filter(one => one.p === RDF_TYPE && one.o.t === 'iri' && one.o.v === value && one.s.t === 'iri')
    .map(one => one.s.v)
    .filter(one => ontology.entities.get(one)?.sorts.has('individual'));

/** The named classes an individual is of. */
export const typesOf = (ontology: Ontology, value: string): string[] =>
  namedOf(objectsOf(ontology, value, RDF_TYPE)).filter(
    one => ontology.entities.get(one)?.sorts.has('class') || one === THING,
  );

/** What an individual is said to have: each triple of it by an object or a data property of the ontology. */
export function assertionsOf(
  ontology: Ontology,
  value: string,
): { readonly object: readonly Triple[]; readonly data: readonly Triple[] } {
  const own = ownOf(ontology, value);
  const sortsOf = (predicate: string): ReadonlySet<EntitySort> | undefined => ontology.entities.get(predicate)?.sorts;
  return {
    object: own.filter(one => sortsOf(one.p)?.has('objectProperty') && one.o.t !== 'literal'),
    data: own.filter(
      one =>
        sortsOf(one.p)?.has('dataProperty') ||
        (one.o.t === 'literal' && sortsOf(one.p) && !sortsOf(one.p)?.has('annotationProperty')),
    ),
  };
}

/** The characteristics a property has, by their names. */
export const characteristicsOf = (ontology: Ontology, value: string): string[] => {
  const types = new Set(namedOf(objectsOf(ontology, value, RDF_TYPE)));
  return CHARACTERISTICS.filter(([, type]) => types.has(type)).map(([name]) => name);
};

/** The sorts an IRI is used as by the predicates and objects of the triples, beside what declares it: what OWL 2 DL
    asks to be declared. */
export function usedAs(ontology: Ontology): Map<string, Set<EntitySort>> {
  const used = new Map<string, Set<EntitySort>>();
  const use = (value: string, sort: EntitySort): void => {
    if (isReserved(value)) {
      return;
    }
    const found = used.get(value);
    if (found) {
      found.add(sort);
    } else {
      used.set(value, new Set([sort]));
    }
  };
  for (const triple of ontology.triples) {
    if (triple.o.t !== 'iri') {
      continue;
    }
    if (triple.p === SUB_CLASS || triple.p === EQUIVALENT_CLASS || triple.p === DISJOINT_WITH) {
      if (triple.s.t === 'iri') {
        use(triple.s.v, 'class');
      }
      use(triple.o.v, 'class');
    }
    if (triple.p === RDF_TYPE && triple.s.t === 'iri' && !isReserved(triple.o.v)) {
      use(triple.o.v, 'class');
    }
    if (triple.p === `${OWL}onProperty` && !ontology.entities.get(triple.o.v)?.sorts.has('dataProperty')) {
      use(triple.o.v, 'objectProperty');
    }
    if (
      (triple.p === `${OWL}someValuesFrom` || triple.p === `${OWL}allValuesFrom` || triple.p === `${OWL}onClass`) &&
      !ontology.entities.get(triple.o.v)?.sorts.has('datatype') &&
      !triple.o.v.startsWith(XSD_NS)
    ) {
      use(triple.o.v, 'class');
    }
  }
  return used;
}

/** The key Link knows an entity by: its link id, or @ and its IRI where it has none (as placedKey of
    core/platform/service/items.ts writes a key of a place). */
export const keyOfEntity = (ontology: Ontology, value: string): string =>
  ontology.entities.get(value)?.id ?? `@${value}`;

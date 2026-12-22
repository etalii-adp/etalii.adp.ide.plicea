/* An OWL 2 ontology as this tool reads it from the triples of its Turtle (W3C OWL 2 Mapping to RDF Graphs): the
   ontology itself, with its IRI, its version IRI, its imports and its annotations, and its entities, each declared by
   its type: classes, object properties, data properties, annotation properties, named individuals and datatypes, as
   Protégé lists them on its tabs. An IRI typed by a class of the ontology is an individual too, as Protégé shows one
   that is not declared. Of each entity the model says what Protégé's description of it says: its annotations, its
   super- and equivalent classes or properties, its domains and ranges, its characteristics, the types of an individual
   and its property assertions. A class expression written as a blank node is said in the Manchester syntax
   (manchester.ts). Nothing here draws or writes. */
import {
  readTurtle,
  RDF_TYPE,
  termKey,
  type Literal,
  type Term,
  type Triple,
  type TurtleDocument,
} from '../format/turtle';
import { OWL, RDFS, SKOS, DC, PLICEA_NS } from '../format/write';
import { present } from '../../../../../core/platform/present';

export { OWL, RDFS };
export const RDF_NS = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#';
export const XSD_NS = 'http://www.w3.org/2001/XMLSchema#';
/* the annotation the tool keeps an entity's link id in (ide-links): an annotation of Plicea, which it declares */
export const PLICEA = PLICEA_NS;
export const ITEM = `${PLICEA}item`;

export const LABEL = `${RDFS}label`;
export const COMMENT = `${RDFS}comment`;
export const SUB_CLASS = `${RDFS}subClassOf`;
export const SUB_PROPERTY = `${RDFS}subPropertyOf`;
export const DOMAIN = `${RDFS}domain`;
export const RANGE = `${RDFS}range`;
export const EQUIVALENT_CLASS = `${OWL}equivalentClass`;
export const EQUIVALENT_PROPERTY = `${OWL}equivalentProperty`;
export const DISJOINT_WITH = `${OWL}disjointWith`;
export const INVERSE_OF = `${OWL}inverseOf`;
export const SAME_AS = `${OWL}sameAs`;
export const DIFFERENT_FROM = `${OWL}differentFrom`;
export const IMPORTS = `${OWL}imports`;
export const VERSION_IRI = `${OWL}versionIRI`;
export const ONTOLOGY = `${OWL}Ontology`;
export const THING = `${OWL}Thing`;
export const NOTHING = `${OWL}Nothing`;

/* the six sorts of entity, as the tabs of the tool name them */
export type EntitySort = 'class' | 'objectProperty' | 'dataProperty' | 'annotationProperty' | 'individual' | 'datatype';
export const SORTS: readonly EntitySort[] = [
  'class',
  'objectProperty',
  'dataProperty',
  'annotationProperty',
  'individual',
  'datatype',
];
/* the type that declares each sort */
export const DECLARES: Readonly<Record<EntitySort, string>> = {
  class: `${OWL}Class`,
  objectProperty: `${OWL}ObjectProperty`,
  dataProperty: `${OWL}DatatypeProperty`,
  annotationProperty: `${OWL}AnnotationProperty`,
  individual: `${OWL}NamedIndividual`,
  datatype: `${RDFS}Datatype`,
};
/* what an entity of each sort is called, one and several */
export const SORT_NAMES: Readonly<Record<EntitySort, readonly [string, string]>> = {
  class: ['Class', 'Classes'],
  objectProperty: ['Object property', 'Object properties'],
  dataProperty: ['Data property', 'Data properties'],
  annotationProperty: ['Annotation property', 'Annotation properties'],
  individual: ['Individual', 'Individuals'],
  datatype: ['Datatype', 'Datatypes'],
};
/* the characteristics of a property, by the type that says it, and which sorts of property have it */
export const CHARACTERISTICS: ReadonlyArray<readonly [string, string, readonly EntitySort[]]> = [
  ['Functional', `${OWL}FunctionalProperty`, ['objectProperty', 'dataProperty']],
  ['Inverse functional', `${OWL}InverseFunctionalProperty`, ['objectProperty']],
  ['Transitive', `${OWL}TransitiveProperty`, ['objectProperty']],
  ['Symmetric', `${OWL}SymmetricProperty`, ['objectProperty']],
  ['Asymmetric', `${OWL}AsymmetricProperty`, ['objectProperty']],
  ['Reflexive', `${OWL}ReflexiveProperty`, ['objectProperty']],
  ['Irreflexive', `${OWL}IrreflexiveProperty`, ['objectProperty']],
];
/* the datatypes OWL 2 has of its own, which a data property's range is chosen from beside the ontology's */
export const BUILT_IN_DATATYPES: readonly string[] = [
  'string',
  'boolean',
  'decimal',
  'integer',
  'nonNegativeInteger',
  'positiveInteger',
  'double',
  'float',
  'dateTime',
  'dateTimeStamp',
  'anyURI',
  'normalizedString',
  'token',
  'language',
  'long',
  'int',
  'short',
  'byte',
  'hexBinary',
  'base64Binary',
].map(name => `${XSD_NS}${name}`);
/* the annotation properties OWL 2 knows of its own and those most ontologies use, offered beside the ontology's */
export const BUILT_IN_ANNOTATIONS: readonly string[] = [
  LABEL,
  COMMENT,
  `${RDFS}seeAlso`,
  `${RDFS}isDefinedBy`,
  `${OWL}deprecated`,
  `${OWL}versionInfo`,
  `${SKOS}prefLabel`,
  `${SKOS}altLabel`,
  `${SKOS}definition`,
  `${SKOS}example`,
  `${SKOS}note`,
  `${DC}creator`,
  `${DC}description`,
  `${DC}title`,
  `${DC}license`,
];

/* the predicates of the structure of an ontology: what an annotation of an entity is not */
const STRUCTURAL = new Set([
  RDF_TYPE,
  SUB_CLASS,
  SUB_PROPERTY,
  DOMAIN,
  RANGE,
  EQUIVALENT_CLASS,
  EQUIVALENT_PROPERTY,
  DISJOINT_WITH,
  INVERSE_OF,
  SAME_AS,
  DIFFERENT_FROM,
  IMPORTS,
  VERSION_IRI,
  ITEM,
  `${OWL}propertyDisjointWith`,
  `${OWL}disjointUnionOf`,
  `${OWL}hasKey`,
  `${OWL}propertyChainAxiom`,
  `${OWL}equivalentClass`,
  `${OWL}onDatatype`,
  `${OWL}withRestrictions`,
]);

export interface Annotation {
  readonly property: string;
  readonly value: Term;
}
export interface Entity {
  readonly iri: string;
  readonly sorts: ReadonlySet<EntitySort>;
  readonly annotations: readonly Annotation[];
  /* its link id (ide-links), where it was linked */
  readonly id?: string;
}
export interface OntologyHeader {
  /* its subject: an IRI, or a blank node for an ontology without one */
  readonly subject?: Term;
  readonly iri?: string;
  readonly versionIri?: string;
  readonly imports: readonly string[];
  readonly annotations: readonly Annotation[];
}

/** An ontology as the tool reads it: the Turtle it is read from, its triples by subject, its header and its entities. */
export interface Ontology {
  readonly turtle: TurtleDocument;
  readonly triples: readonly Triple[];
  readonly header: OntologyHeader;
  readonly entities: ReadonlyMap<string, Entity>;
  /* the triples of each subject, by the subject's key (termKey) */
  readonly of: ReadonlyMap<string, readonly Triple[]>;
}

const isIri = (term: Term): term is Extract<Term, { t: 'iri' }> => term.t === 'iri';

/* the sort an rdf:type says, where it declares one */
const SORT_OF_TYPE = new Map<string, EntitySort>([
  ...SORTS.map(sort => [DECLARES[sort], sort] as const),
  [`${RDFS}Class`, 'class'],
  [`${RDF_NS}Property`, 'objectProperty'],
  ...CHARACTERISTICS.filter(([, , sorts]) => sorts.length === 1).map(([, type]) => [type, 'objectProperty'] as const),
]);

/* the IRIs OWL and RDF name of their own, which are no entities of an ontology */
const RESERVED = [RDF_NS, RDFS, OWL, XSD_NS];
export const isReserved = (value: string): boolean => RESERVED.some(space => value.startsWith(space));

/** Reads an ontology from the triples of a Turtle document. */
export function ontologyOf(turtle: TurtleDocument): Ontology {
  const triples = turtle.triples;
  const of = new Map<string, Triple[]>();
  for (const triple of triples) {
    const key = termKey(triple.s);
    const list = of.get(key);
    if (list) {
      list.push(triple);
    } else {
      of.set(key, [triple]);
    }
  }
  const sorts = new Map<string, Set<EntitySort>>();
  const sorted = (value: string, sort: EntitySort): void => {
    if (isReserved(value) && !(sort === 'annotationProperty' && value.startsWith(PLICEA))) {
      return;
    }
    const found = sorts.get(value);
    if (found) {
      found.add(sort);
    } else {
      sorts.set(value, new Set([sort]));
    }
  };
  let header: Term | undefined;
  for (const triple of triples) {
    if (triple.p !== RDF_TYPE || !isIri(triple.o)) {
      continue;
    }
    if (triple.o.v === ONTOLOGY) {
      header ??= triple.s;
      continue;
    }
    const sort = SORT_OF_TYPE.get(triple.o.v);
    if (sort && isIri(triple.s)) {
      sorted(triple.s.v, sort);
    }
  }
  /* a subject typed by a class of the ontology is an individual, as Protégé shows it */
  for (const triple of triples) {
    if (triple.p === RDF_TYPE && isIri(triple.s) && isIri(triple.o) && sorts.get(triple.o.v)?.has('class')) {
      sorted(triple.s.v, 'individual');
    }
  }
  /* an object or a data property says what an individual is related to, which is no annotation of it */
  const asserting = (predicate: string): boolean =>
    !!sorts.get(predicate)?.has('objectProperty') || !!sorts.get(predicate)?.has('dataProperty');
  const annotationsOf = (own: readonly Triple[]): Annotation[] =>
    own
      .filter(one => !STRUCTURAL.has(one.p) && one.p !== ITEM && !asserting(one.p))
      .map(one => ({ property: one.p, value: one.o }));
  const entities = new Map<string, Entity>();
  for (const [value, kinds] of sorts) {
    const own = of.get(`<${value}`) ?? [];
    const id = own.find(one => one.p === ITEM && one.o.t === 'literal')?.o.v;
    entities.set(value, {
      iri: value,
      sorts: kinds,
      annotations: annotationsOf(own),
      ...(id ? { id } : {}),
    });
  }
  const headed = header ? (of.get(termKey(header)) ?? []) : [];
  const version = headed.find(one => one.p === VERSION_IRI && isIri(one.o))?.o.v;
  return {
    turtle,
    triples,
    of,
    entities,
    header: {
      ...(header ? { subject: header } : {}),
      ...(header && isIri(header) ? { iri: header.v } : {}),
      ...(version ? { versionIri: version } : {}),
      imports: headed.filter(one => one.p === IMPORTS && isIri(one.o)).map(one => one.o.v),
      annotations: annotationsOf(headed),
    },
  };
}

/* the ontologies read lately, by their texts: an edit, a check and a view of one text read it once */
const READ = new Map<string, Ontology>();
const MOST_KEPT = 8;
/** The ontology of a Turtle text, read once for each text. */
export function ontologyOfText(text: string): Ontology {
  const kept = READ.get(text);
  if (kept) {
    return kept;
  }
  const ontology = ontologyOf(readTurtle(text));
  READ.set(text, ontology);
  if (READ.size > MOST_KEPT) {
    READ.delete(present(READ.keys().next().value, 'READ.keys().next().value'));
  }
  return ontology;
}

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
  return label?.v || shortName(ontology, value);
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

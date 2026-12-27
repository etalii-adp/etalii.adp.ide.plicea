/* An OWL 2 ontology as this tool reads it from the triples of its Turtle (W3C OWL 2 Mapping to RDF Graphs): the
   ontology itself, with its IRI, its version IRI, its imports and its annotations, and its entities, each declared by
   its type: classes, object properties, data properties, annotation properties, named individuals and datatypes, as
   Protégé lists them on its tabs. An IRI typed by a class of the ontology is an individual too, as Protégé shows one
   that is not declared. Of each entity the model says what Protégé's description of it says: its annotations, its
   super- and equivalent classes or properties, its domains and ranges, its characteristics, the types of an individual
   and its property assertions. A class expression written as a blank node is said in the Manchester syntax
   (manchester.ts). Nothing here draws or writes. */
import { DC, OWL, PLICEA_NS, RDFS, SKOS } from '../format/write';
import { RDF_TYPE, type Term, type Triple, type TurtleDocument, termKey } from '../format/turtle';
import { readTurtle } from '../format/read-turtle';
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

export const isIri = (term: Term): term is Extract<Term, { t: 'iri' }> => term.t === 'iri';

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

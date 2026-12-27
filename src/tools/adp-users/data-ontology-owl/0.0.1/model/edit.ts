/* What changes an OWL ontology, for the designer, its Properties, its Toolbox, the agent and Link alike: each change
   made on the triples of the ontology as it is read from its text (Editing), and written back as a text in which only
   the statements it changed are written again (format/write.ts, rewritten). An entity is added with the IRI its name
   makes in the ontology's own namespace, renamed with every triple that names it, and taken away with every triple
   that names it, a class expression that names it as a whole; an annotation, a parent, a domain, a range, a
   characteristic, a type, a restriction and an assertion are each added and taken away. A change that OWL 2 or the
   text cannot take is thrown as an Error, whose words say why. */
import { type Editing, entityOrError, namespaceOf } from './entities';
import { RDF_TYPE, type Term, iri, literal, sameTerm, termKey } from '../format/turtle';
import {
  CHARACTERISTICS,
  DECLARES,
  EQUIVALENT_CLASS,
  IMPORTS,
  ITEM,
  LABEL,
  ONTOLOGY,
  OWL,
  type Ontology,
  RANGE,
  SUB_CLASS,
  VERSION_IRI,
  XSD_NS,
} from './owl';
import { objectsOf, shortName } from './ontology-parts';
import { nonEmpty } from '../../../../../core/platform/present';

/** Adds an annotation: a literal, in a language where one is given, or an IRI where the value is one. */
export function addAnnotation(
  editing: Editing,
  subject: Term,
  property: string,
  value: string,
  language?: string,
): void {
  const text = value.trim();
  if (!text) {
    throw new Error('An annotation has a value.');
  }
  const asIri = /^<[^>\s]+>$/.test(text) ? text.slice(1, -1) : /^https?:\/\/\S+$/.test(text) ? text : undefined;
  editing.add(subject, property, asIri ? iri(asIri) : literal(text, nonEmpty(language?.trim())));
}

/** Sets the named objects of a predicate of a subject (its parents, domains, ranges, types), keeping its class
    expressions. */
export function setNamed(
  editing: Editing,
  subject: string,
  predicate: string,
  values: readonly string[],
  keep?: (value: string) => boolean,
): void {
  const term = iri(subject);
  editing.drop(one => one.p === predicate && sameTerm(one.s, term) && one.o.t === 'iri' && !(keep?.(one.o.v) ?? false));
  for (const value of values) {
    editing.add(term, predicate, iri(value));
  }
}

/** Adds or takes away a named object of a predicate of a subject. */
export function setLinked(editing: Editing, subject: string, predicate: string, value: string, on: boolean): void {
  if (on) {
    editing.add(iri(subject), predicate, iri(value));
  } else {
    editing.drop(one => one.p === predicate && sameTerm(one.s, iri(subject)) && sameTerm(one.o, iri(value)));
  }
}

/** Gives a property a characteristic, or takes it away, by its name (Functional, Transitive, …). */
export function setCharacteristic(editing: Editing, property: string, name: string, on: boolean): void {
  const found = CHARACTERISTICS.find(([said]) => said.toLowerCase() === name.trim().toLowerCase());
  if (!found) {
    throw new Error(`${name} is no characteristic of a property: ${CHARACTERISTICS.map(([said]) => said).join(', ')}.`);
  }
  setLinked(editing, property, RDF_TYPE, found[1], on);
}

/* the restrictions a class can be given, as the Manchester syntax says them, and the predicate of each */
export const QUANTIFIERS = ['some', 'only', 'value', 'min', 'max', 'exactly'] as const;
export type Quantifier = (typeof QUANTIFIERS)[number];

/* the predicates of a cardinality, of one that names what it counts and of one that does not */
const QUALIFIED = {
  min: 'minQualifiedCardinality',
  max: 'maxQualifiedCardinality',
  exactly: 'qualifiedCardinality',
} as const;
const UNQUALIFIED = { min: 'minCardinality', max: 'maxCardinality', exactly: 'cardinality' } as const;

/** Adds a restriction to a class, as a superclass (or an equivalent class): property, quantifier and what it is
    restricted to, a class, a datatype, an individual or a value, and the count of a cardinality. */
export function addRestriction(
  editing: Editing,
  subject: string,
  options: {
    readonly property: string;
    readonly quantifier: Quantifier;
    readonly filler?: Term;
    readonly count?: number;
    readonly equivalent?: boolean;
  },
): void {
  const { property, quantifier, filler, count } = options;
  const node = editing.newBlank();
  editing.add(node, RDF_TYPE, iri(`${OWL}Restriction`));
  editing.add(node, `${OWL}onProperty`, iri(property));
  const data = editing.ontology.entities.get(property)?.sorts.has('dataProperty') ?? false;
  if (quantifier === 'some' || quantifier === 'only' || quantifier === 'value') {
    if (!filler) {
      throw new Error(`A restriction "${quantifier}" names what it restricts the property to.`);
    }
    editing.add(
      node,
      `${OWL}${{ some: 'someValuesFrom', only: 'allValuesFrom', value: 'hasValue' }[quantifier]}`,
      filler,
    );
  } else {
    if (count === undefined || !Number.isInteger(count) || count < 0) {
      throw new Error(`A restriction "${quantifier}" has a count: a whole number, 0 or more.`);
    }
    const predicate = (filler ? QUALIFIED : UNQUALIFIED)[quantifier];
    editing.add(node, `${OWL}${predicate}`, literal(String(count), undefined, `${XSD_NS}nonNegativeInteger`));
    if (filler) {
      editing.add(node, `${OWL}${data ? 'onDataRange' : 'onClass'}`, filler);
    }
  }
  editing.add(iri(subject), options.equivalent ? EQUIVALENT_CLASS : SUB_CLASS, node);
}

/** Takes away a class expression of a subject by its blank node, with all it is made of. */
export function removeExpression(editing: Editing, subject: string, predicate: string, node: string): void {
  const found = editing.triples.find(
    one => one.p === predicate && sameTerm(one.s, iri(subject)) && one.o.t === 'blank' && one.o.v === node,
  );
  if (found) {
    editing.dropWith(found);
  }
}

/** The literal a value of a data property is written as: of the property's range where that is a datatype of XML
    Schema, which it is held to, else a string. */
export function valueFor(ontology: Ontology, property: string, value: string): Term {
  const range = objectsOf(ontology, property, RANGE).find(one => one.t === 'iri')?.v;
  const text = value.trim();
  if (!range || !range.startsWith(XSD_NS) || range === `${XSD_NS}string`) {
    return literal(text);
  }
  const type = range.slice(XSD_NS.length);
  const fits: Readonly<Record<string, RegExp>> = {
    integer: /^[+-]?\d+$/,
    int: /^[+-]?\d+$/,
    long: /^[+-]?\d+$/,
    short: /^[+-]?\d+$/,
    byte: /^[+-]?\d+$/,
    nonNegativeInteger: /^\+?\d+$/,
    positiveInteger: /^\+?0*[1-9]\d*$/,
    decimal: /^[+-]?(\d+(\.\d*)?|\.\d+)$/,
    double: /^([+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?|INF|-INF|NaN)$/,
    float: /^([+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?|INF|-INF|NaN)$/,
    boolean: /^(true|false|1|0)$/,
    date: /^-?\d{4,}-\d{2}-\d{2}(Z|[+-]\d{2}:\d{2})?$/,
    dateTime: /^-?\d{4,}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})?$/,
  };
  const rule = fits[type];
  if (rule && !rule.test(text)) {
    throw new Error(
      `"${value}" is no ${type}, which ${shortName(ontology, property)} takes (its range is xsd:${type}).`,
    );
  }
  return literal(text, undefined, range);
}

/** Says an individual has a value of a property: another individual for an object property, a literal for a data
    property (valueFor). */
export function addAssertion(editing: Editing, individual: string, property: string, value: string): void {
  const entity = editing.ontology.entities.get(property);
  if (entity?.sorts.has('dataProperty')) {
    editing.add(iri(individual), property, valueFor(editing.ontology, property, value));
    return;
  }
  if (!entity?.sorts.has('objectProperty')) {
    throw new Error(`${shortName(editing.ontology, property)} is neither an object nor a data property.`);
  }
  editing.add(iri(individual), property, iri(entityOrError(editing.ontology, value, 'individual')));
}

/** Takes away one triple of a subject by its key (format/turtle.ts, tripleKey), with the blank nodes it leads to. */
export function removeTriple(editing: Editing, key: string): void {
  const found = editing.triples.find(one => `${termKey(one.s)} <${one.p}> ${termKey(one.o)}` === key);
  if (found) {
    editing.dropWith(found);
  }
}

/** Gives an entity the link id ide-links linked it by, declaring Plicea's annotation where the ontology has not. */
export function setItemId(editing: Editing, value: string, id: string): void {
  const item = iri(ITEM);
  if (!editing.has(item, RDF_TYPE, iri(DECLARES.annotationProperty))) {
    editing.add(item, RDF_TYPE, iri(DECLARES.annotationProperty));
    editing.add(item, LABEL, literal('Plicea item', 'en'));
  }
  editing.drop(one => one.p === ITEM && sameTerm(one.s, iri(value)));
  editing.add(iri(value), ITEM, literal(id));
}

/* the subject of the ontology itself, which an ontology without one gets */
function headerOf(editing: Editing): Term {
  const found = editing.triples.find(one => one.p === RDF_TYPE && one.o.t === 'iri' && one.o.v === ONTOLOGY)?.s;
  if (found) {
    return found;
  }
  const made = iri(namespaceOf(editing.ontology).replace(/#$/, ''));
  editing.add(made, RDF_TYPE, iri(ONTOLOGY));
  return made;
}

/** Sets the IRI of the ontology itself, its version IRI, its imports, or an annotation of it. */
export function setHeader(
  editing: Editing,
  change: { readonly iri?: string; readonly versionIri?: string; readonly imports?: readonly string[] },
): void {
  let subject = headerOf(editing);
  if (change.iri !== undefined) {
    const to = change.iri.trim();
    if (!/^\S[^\s:]*:\S+$/.test(to)) {
      throw new Error(`"${change.iri}" is no IRI: an IRI is written as http://example.org/ontology.`);
    }
    const from = subject;
    editing.renamed.set(termKey(iri(to)), termKey(from));
    editing.triples = editing.triples.map(one => ({
      s: sameTerm(one.s, from) ? iri(to) : one.s,
      p: one.p,
      o: sameTerm(one.o, from) ? iri(to) : one.o,
    }));
    subject = iri(to);
  }
  if (change.versionIri !== undefined) {
    const header = subject;
    editing.drop(one => one.p === VERSION_IRI && sameTerm(one.s, header));
    if (change.versionIri.trim()) {
      editing.add(subject, VERSION_IRI, iri(change.versionIri.trim()));
    }
  }
  if (change.imports) {
    const header = subject;
    editing.drop(one => one.p === IMPORTS && sameTerm(one.s, header));
    for (const one of change.imports) {
      if (one.trim()) {
        editing.add(subject, IMPORTS, iri(one.trim()));
      }
    }
  }
}

/** The subject of the ontology itself, for an annotation of it. */
export const headerSubject = (editing: Editing): Term => headerOf(editing);

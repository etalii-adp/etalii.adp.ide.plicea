/* What changes an OWL ontology, for the designer, its Properties, its Toolbox, the agent and Link alike: each change
   made on the triples of the ontology as it is read from its text (Editing), and written back as a text in which only
   the statements it changed are written again (format/write.ts, rewritten). An entity is added with the IRI its name
   makes in the ontology's own namespace, renamed with every triple that names it, and taken away with every triple
   that names it, a class expression that names it as a whole; an annotation, a parent, a domain, a range, a
   characteristic, a type, a restriction and an assertion are each added and taken away. A change that OWL 2 or the
   text cannot take is thrown as an Error, whose words say why. */
import {
  readTurtle,
  RDF_TYPE,
  RDF_FIRST,
  RDF_REST,
  RDF_NIL,
  blank,
  iri,
  literal,
  sameTerm,
  termKey,
  type Term,
  type Triple,
} from '../format/turtle';
import { rewritten } from '../format/write';
import {
  CHARACTERISTICS,
  DECLARES,
  ITEM,
  LABEL,
  ONTOLOGY,
  OWL,
  PARENT_OF,
  IMPORTS,
  VERSION_IRI,
  SUB_CLASS,
  EQUIVALENT_CLASS,
  RANGE,
  XSD_NS,
  isReserved,
  ontologyOf,
  objectsOf,
  shownName,
  shortName,
  type EntitySort,
  type Ontology,
} from './owl';
import { present } from '../../../../../core/platform/present';

/** An ontology while it is changed: the text it was read from, and its triples as they are now. */
export class Editing {
  readonly ontology: Ontology;
  triples: Triple[];
  /* the subjects renamed, each new key with the old one, so that the text writes one where it was */
  readonly renamed = new Map<string, string>();
  private made = 0;

  constructor(readonly before: string) {
    this.ontology = ontologyOf(readTurtle(before));
    const fault = this.ontology.turtle.fault;
    if (fault) {
      throw new Error(
        `The Turtle cannot be read at line ${fault.line}, column ${fault.column}: ${fault.message}. Correct it as text first.`,
      );
    }
    this.triples = [...this.ontology.triples];
  }

  /** The text with the changes made. */
  text(): string {
    return rewritten(this.before, this.ontology.turtle, this.triples, this.renamed);
  }

  /** The ontology as it is now, read from the triples alone. */
  now(): Ontology {
    return ontologyOf({ ...this.ontology.turtle, triples: this.triples, owners: [], statements: [] });
  }

  has(s: Term, p: string, o: Term): boolean {
    return this.triples.some(one => one.p === p && sameTerm(one.s, s) && sameTerm(one.o, o));
  }
  add(s: Term, p: string, o: Term): void {
    if (!this.has(s, p, o)) {
      this.triples.push({ s, p, o });
    }
  }
  drop(test: (triple: Triple) => boolean): void {
    this.triples = this.triples.filter(one => !test(one));
  }

  /** A blank node no triple has yet. */
  newBlank(): Term {
    const taken = new Set(
      this.triples
        .flatMap(one => [one.s, one.o])
        .filter(one => one.t === 'blank')
        .map(one => one.v),
    );
    let label: string;
    do {
      label = `n.${++this.made}`;
    } while (taken.has(label));
    return blank(label);
  }

  /* the triples of the blank nodes a term leads to, and the term's own where it is a blank node */
  closureOf(start: Term): Set<string> {
    const nodes = new Set<string>();
    const walk = (term: Term): void => {
      if (term.t !== 'blank' || nodes.has(term.v)) {
        return;
      }
      nodes.add(term.v);
      for (const one of this.triples) {
        if (one.s.t === 'blank' && one.s.v === term.v) {
          walk(one.o);
        }
      }
    };
    walk(start);
    return nodes;
  }

  /** Takes a triple away, and with it the blank nodes its object leads to that nothing else names. */
  dropWith(triple: Triple): void {
    const nodes = this.closureOf(triple.o);
    this.drop(
      one =>
        (one.p === triple.p && sameTerm(one.s, triple.s) && sameTerm(one.o, triple.o)) ||
        (one.s.t === 'blank' && nodes.has(one.s.v)),
    );
  }

  /** A list of terms as an rdf:List, and its first node. */
  listOf(members: readonly Term[]): Term {
    if (!members.length) {
      return iri(RDF_NIL);
    }
    const nodes = members.map(() => this.newBlank());
    nodes.forEach((node, index) => {
      this.add(node, RDF_FIRST, present(members[index], 'members[index]'));
      this.add(node, RDF_REST, nodes[index + 1] ?? iri(RDF_NIL));
    });
    return present(nodes[0], 'nodes[0]');
  }
}

/** Reads a text, makes a change of it and answers the text it is afterwards. */
export function edited(text: string, change: (editing: Editing) => void): string {
  const editing = new Editing(text);
  change(editing);
  return editing.text();
}

/* the namespace the entities of an ontology are named in: its empty prefix, else its IRI and #, else an example's */
export function namespaceOf(ontology: Ontology): string {
  const own = ontology.turtle.prefixes[''];
  if (own) {
    return own;
  }
  const header = ontology.header.iri;
  if (header) {
    return /[#/]$/.test(header) ? header : `${header}#`;
  }
  return 'http://example.org/ontology#';
}

/** The local name a name makes: its words joined, without what an IRI cannot hold. */
export const localOf = (name: string): string =>
  name
    .trim()
    .replace(/(?<!\s)\s+(\S)/g, (_match, first: string) => first.toUpperCase())
    .replace(/[^A-Za-z0-9_\-.\u00C0-\uFFFF]/g, '')
    .replace(/^[.-]+|(?<!\.)\.+$/g, '');

/** The IRI a name makes in the ontology's namespace, one no entity has yet; a name that is an IRI or a prefixed name
    of a declared prefix is taken as that. */
export function iriFor(editing: Editing, name: string): string {
  const typed = name.trim();
  if (/^<[^>\s]+>$/.test(typed)) {
    return typed.slice(1, -1);
  }
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\/\S+$/.test(typed) || /^urn:\S+$/.test(typed)) {
    return typed;
  }
  const prefixed = /^([A-Za-z][\w.-]*)?:([^\s]+)$/.exec(typed);
  if (prefixed && (prefixed[1] ?? '') in editing.ontology.turtle.prefixes) {
    return (
      present(
        editing.ontology.turtle.prefixes[prefixed[1] ?? ''],
        "editing.ontology.turtle.prefixes[prefixed[1] ?? '']",
      ) + prefixed[2]
    );
  }
  const local = localOf(typed);
  if (!local) {
    throw new Error(`"${name}" makes no name of an entity: use letters or digits.`);
  }
  const space = namespaceOf(editing.ontology);
  const taken = new Set(
    editing.triples
      .flatMap(one => [one.s, one.o])
      .filter(one => one.t === 'iri')
      .map(one => one.v),
  );
  let made = `${space}${local}`;
  for (let count = 2; taken.has(made); count++) {
    made = `${space}${local}${count}`;
  }
  return made;
}

/** Finds an entity by what it is called: its IRI (with or without < >), its prefixed name, its local name or its label,
    of a sort where one is named. */
export function entityNamed(ontology: Ontology, name: string, sort?: EntitySort): string | undefined {
  const typed = name.trim().replace(/^<(.*)>$/, '$1');
  const fits = (value: string): boolean => {
    const entity = ontology.entities.get(value);
    return !!entity && (!sort || entity.sorts.has(sort));
  };
  if (fits(typed)) {
    return typed;
  }
  const prefixed = /^([A-Za-z][\w.-]*)?:(.+)$/.exec(typed);
  if (prefixed) {
    const space = ontology.turtle.prefixes[prefixed[1] ?? ''];
    if (space && fits(space + prefixed[2])) {
      return space + prefixed[2];
    }
  }
  const all = [...ontology.entities.keys()].filter(fits);
  const lower = typed.toLowerCase();
  return (
    all.find(value => shortName(ontology, value).toLowerCase() === lower) ??
    all.find(value => /(?<![^#/])[^#/]*$/.exec(value)?.[0]?.toLowerCase() === lower) ??
    all.find(value => shownName(ontology, value).toLowerCase() === lower)
  );
}

/** Like entityNamed, but an entity that is not there is an Error that says so. */
export function entityOrError(ontology: Ontology, name: string, sort?: EntitySort): string {
  const found = entityNamed(ontology, name, sort);
  if (found) {
    return found;
  }
  const what = sort
    ? {
        class: 'class',
        objectProperty: 'object property',
        dataProperty: 'data property',
        annotationProperty: 'annotation property',
        individual: 'individual',
        datatype: 'datatype',
      }[sort]
    : 'entity';
  throw new Error(`The ontology has no ${what} "${name}".`);
}

/** Adds an entity of a sort, named so, under a parent of its sort or, for an individual, of a class; answers its IRI. A
    name that is not its local name, as one of several words, becomes its label. */
export function addEntity(
  editing: Editing,
  sort: EntitySort,
  name: string,
  options: { readonly parent?: string; readonly types?: readonly string[]; readonly label?: string } = {},
): string {
  const value = iriFor(editing, name);
  if (isReserved(value)) {
    throw new Error(`${name} is a name OWL keeps for itself.`);
  }
  const subject = iri(value);
  editing.add(subject, RDF_TYPE, iri(DECLARES[sort]));
  const by = PARENT_OF[sort];
  if (options.parent && by) {
    editing.add(subject, by, iri(options.parent));
  }
  for (const type of options.types ?? []) {
    editing.add(subject, RDF_TYPE, iri(type));
  }
  const label = options.label ?? (/[\s]/.test(name.trim()) ? name.trim() : '');
  if (label) {
    editing.add(subject, LABEL, literal(label, 'en'));
  }
  return value;
}

/** Takes an entity away: every triple that names it, and every class expression and list that names it, whole. */
export function removeEntity(editing: Editing, value: string): void {
  const term = iri(value);
  /* the blank node at the top of each structure that names it, from which all of it is taken away */
  const tops = new Set<string>();
  const topOf = (node: Term, seen = new Set<string>()): Term => {
    if (node.t !== 'blank' || seen.has(node.v)) {
      return node;
    }
    seen.add(node.v);
    const naming = editing.triples.find(one => one.o.t === 'blank' && one.o.v === node.v);
    return naming && naming.s.t === 'blank' ? topOf(naming.s, seen) : node;
  };
  for (const one of editing.triples) {
    if (one.s.t === 'blank' && (sameTerm(one.o, term) || one.p === value)) {
      tops.add(termKey(topOf(one.s)));
    }
  }
  const doomed = new Set<string>();
  for (const top of tops) {
    for (const node of editing.closureOf(blank(top.slice(2)))) {
      doomed.add(node);
    }
  }
  editing.drop(
    one =>
      sameTerm(one.s, term) ||
      sameTerm(one.o, term) ||
      one.p === value ||
      (one.s.t === 'blank' && doomed.has(one.s.v)) ||
      (one.o.t === 'blank' && doomed.has(one.o.v)),
  );
}

/** Gives an entity another IRI, in every triple that names it. */
export function renameEntity(editing: Editing, from: string, to: string): void {
  if (from === to) {
    return;
  }
  if (editing.ontology.entities.has(to)) {
    throw new Error(`The ontology has ${shortName(editing.ontology, to)} already.`);
  }
  const swap = (term: Term): Term => (term.t === 'iri' && term.v === from ? iri(to) : term);
  editing.renamed.set(termKey(iri(to)), termKey(iri(from)));
  editing.triples = editing.triples.map(one => ({ s: swap(one.s), p: one.p === from ? to : one.p, o: swap(one.o) }));
}

/** Sets the values of an annotation of a subject in one language: those of that language (or of none) are replaced by
    the one given, and an empty text takes them away. */
export function setAnnotation(
  editing: Editing,
  subject: Term,
  property: string,
  value: string,
  language?: string,
): void {
  const lang = language?.trim().toLowerCase() || undefined;
  const same = (term: Term): boolean => term.t === 'literal' && (term.lang ?? '') === (lang ?? '');
  const values = editing.triples.filter(one => one.p === property && sameTerm(one.s, subject));
  const replaced = values.some(one => same(one.o))
    ? values.filter(one => same(one.o))
    : values.length === 1 && present(values[0], 'values[0]').o.t === 'literal'
      ? values
      : [];
  editing.drop(one => replaced.includes(one));
  if (value.trim()) {
    editing.add(subject, property, literal(value.trim(), lang));
  }
}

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
  editing.add(subject, property, asIri ? iri(asIri) : literal(text, language?.trim() || undefined));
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

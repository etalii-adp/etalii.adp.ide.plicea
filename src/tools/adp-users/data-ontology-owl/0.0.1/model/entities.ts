/* Edits of the entities of an ontology: adding, removing, renaming and annotating one. */
import { DECLARES, type EntitySort, LABEL, type Ontology, isReserved, ontologyOf } from './owl';
import {
  RDF_FIRST,
  RDF_NIL,
  RDF_REST,
  RDF_TYPE,
  type Term,
  type Triple,
  blank,
  iri,
  literal,
  sameTerm,
  termKey,
} from '../format/turtle';
import { readTurtle } from '../format/read-turtle';
import { rewritten } from '../format/write';
import { present, nonEmpty } from '../../../../../core/platform/present';
import { PARENT_OF, shortName, shownName } from './ontology-parts';

/** An ontology while it is changed: the text it was read from, and its triples as they are now. */
export class Editing {
  readonly ontology: Ontology;
  triples: Triple[];
  /* the subjects renamed, each new key with the old one, so that the text writes one where it was */
  readonly renamed = new Map<string, string>();
  private made = 0;

  readonly before: string;

  constructor(before: string) {
    this.before = before;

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
    return naming?.s.t === 'blank' ? topOf(naming.s, seen) : node;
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
  const lang = nonEmpty(language?.trim().toLowerCase());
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

/* A class expression or a data range of an ontology as Protégé says it, in the OWL 2 Manchester syntax (W3C note,
   2012): a named class by its name, a restriction as "feeds some Line", "hasPart min 2 Pump", "voltage value 230",
   an intersection with and, a union with or, a complement with not, an enumeration between { }, and a datatype
   restriction as xsd:integer[>= 0]. Its parts are read from the blank nodes of the triples (W3C OWL 2 Mapping to RDF
   Graphs, table 13 and 14); one that is no expression of OWL 2 is said by what is known of it. */
import { RDF_FIRST, RDF_NIL, RDF_REST, RDF_TYPE, XSD, type Term } from '../format/turtle';
import { literalText } from '../format/write';
import { OWL, type Ontology } from './owl';
import { objectsOf, shownName } from './ontology-parts';

/* the members of an rdf:List, in their order; none for one that is not a list */
export function listOf(ontology: Ontology, start: Term): Term[] {
  const members: Term[] = [];
  const seen = new Set<string>();
  let node: Term | undefined = start;
  while (node && !(node.t === 'iri' && node.v === RDF_NIL)) {
    if (node.t !== 'blank' || seen.has(node.v)) {
      break;
    }
    seen.add(node.v);
    const first = objectsOf(ontology, node, RDF_FIRST)[0];
    if (first) {
      members.push(first);
    }
    node = objectsOf(ontology, node, RDF_REST)[0];
  }
  return members;
}

const RESTRICTIONS: ReadonlyArray<readonly [string, string]> = [
  ['someValuesFrom', 'some'],
  ['allValuesFrom', 'only'],
  ['hasValue', 'value'],
];
const CARDINALITIES: ReadonlyArray<readonly [string, string]> = [
  ['minQualifiedCardinality', 'min'],
  ['maxQualifiedCardinality', 'max'],
  ['qualifiedCardinality', 'exactly'],
  ['minCardinality', 'min'],
  ['maxCardinality', 'max'],
  ['cardinality', 'exactly'],
];
const FACETS: Readonly<Record<string, string>> = {
  minInclusive: '>=',
  maxInclusive: '<=',
  minExclusive: '>',
  maxExclusive: '<',
  length: 'length',
  minLength: 'minLength',
  maxLength: 'maxLength',
  pattern: 'pattern',
  langRange: 'langRange',
};

/* a part of an expression where it is not one word: between ( ) */
function wrapped(text: string): string {
  const bare = !/\s/.test(text) || text.startsWith('(') || text.startsWith('{');
  return bare ? text : '(' + text + ')';
}

/** A term of a class expression as it is said: a name by its name, a literal as Turtle writes it, a blank node as
    the expression it is. */
export function said(ontology: Ontology, term: Term, depth = 0): string {
  if (term.t === 'iri') {
    return shownName(ontology, term.v);
  }
  if (term.t === 'literal') {
    return literalText(term, { xsd: XSD, ...ontology.turtle.prefixes });
  }
  if (depth > 12) {
    return '…';
  }
  const one = (predicate: string): Term | undefined => objectsOf(ontology, term, `${OWL}${predicate}`)[0];
  const deeper = (part: Term): string => wrapped(said(ontology, part, depth + 1));
  const property = one('onProperty');
  if (property) {
    for (const [predicate, word] of RESTRICTIONS) {
      const filler = one(predicate);
      if (filler) {
        return `${said(ontology, property, depth + 1)} ${word} ${deeper(filler)}`;
      }
    }
    if (one('hasSelf')) {
      return `${said(ontology, property, depth + 1)} Self`;
    }
    for (const [predicate, word] of CARDINALITIES) {
      const count = one(predicate);
      if (!count) {
        continue;
      }
      const of = one('onClass') ?? one('onDataRange');
      return `${said(ontology, property, depth + 1)} ${word} ${count.v}${of ? ` ${deeper(of)}` : ''}`;
    }
    return `${said(ontology, property, depth + 1)} (a restriction)`;
  }
  const listed = (predicate: string, between: string): string | undefined => {
    const start = one(predicate);
    return start ? listOf(ontology, start).map(deeper).join(between) : undefined;
  };
  const and = listed('intersectionOf', ' and ');
  if (and !== undefined) {
    return and;
  }
  const or = listed('unionOf', ' or ');
  if (or !== undefined) {
    return or;
  }
  const complement = one('complementOf') ?? one('datatypeComplementOf');
  if (complement) {
    return `not ${deeper(complement)}`;
  }
  const members = one('oneOf');
  if (members) {
    return `{${listOf(ontology, members)
      .map(member => said(ontology, member, depth + 1))
      .join(', ')}}`;
  }
  const datatype = one('onDatatype');
  const facets = one('withRestrictions');
  if (datatype && facets) {
    const limits = listOf(ontology, facets).flatMap(facet =>
      Object.entries(FACETS).flatMap(([name, symbol]) => {
        const value = objectsOf(ontology, facet, `${XSD}${name}`)[0];
        return value ? [`${symbol} ${said(ontology, value, depth + 1)}`] : [];
      }),
    );
    return `${said(ontology, datatype, depth + 1)}[${limits.join(', ')}]`;
  }
  const types = objectsOf(ontology, term, RDF_TYPE).filter(type => type.t === 'iri' && !type.v.startsWith(OWL));
  return types.length ? types.map(type => said(ontology, type, depth + 1)).join(' and ') : '(an anonymous class)';
}

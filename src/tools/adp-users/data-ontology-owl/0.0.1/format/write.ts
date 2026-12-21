/* Turtle as this tool writes it (W3C RDF 1.1 Turtle): a term by the shortest name its prefixes give it, a subject as
   one statement with each predicate on a line of its own, a blank node that one triple names written inside it as
   [ ... ] and a collection as ( ... ). A text is changed by its triples (rewritten): a statement whose triples are the
   same stays as it was written, with its comments and its blank lines; a subject whose triples changed is written
   again where its first statement was; one that is new is added at the end; and a prefix the new statements use that
   the text does not declare is declared after its last directive. */
import {
  RDF,
  RDF_FIRST,
  RDF_NIL,
  RDF_REST,
  RDF_TYPE,
  XSD,
  termKey,
  tripleKey,
  type Term,
  type Triple,
  type TurtleDocument,
} from './turtle';
import { textOrder } from '../../../../../core/platform/order';
import { present } from '../../../../../core/platform/present';

export const RDFS = 'http://www.w3.org/2000/01/rdf-schema#';
export const OWL = 'http://www.w3.org/2002/07/owl#';
export const SKOS = 'http://www.w3.org/2004/02/skos/core#';
export const DC = 'http://purl.org/dc/terms/';
/* where Plicea keeps what it says of an entity of an ontology: its link id (model/owl.ts, ITEM) */
export const PLICEA_NS = 'https://plicea.net/ns/owl#';
/* the prefixes a text gets where it uses one of them and declares none for it */
export const WELL_KNOWN: Readonly<Record<string, string>> = {
  rdf: RDF,
  rdfs: RDFS,
  owl: OWL,
  xsd: XSD,
  skos: SKOS,
  dcterms: DC,
  plicea: PLICEA_NS,
};

const INDENT = '    ';
/* a local name that needs no escape: letters, digits, _ and -, and dots inside it */
const PLAIN_LOCAL =
  /^[A-Za-z0-9_\u00C0-\uFFFF](?:[A-Za-z0-9_.\-\u00B7\u00C0-\uFFFF]*[A-Za-z0-9_\-\u00B7\u00C0-\uFFFF])?$/u;

/** An IRI by its prefixed name, where a prefix gives one whose local part needs no escape, else between < and >. */
export function iriText(value: string, prefixes: Readonly<Record<string, string>>): string {
  let best = '';
  for (const [name, space] of Object.entries(prefixes)) {
    if (!space || !value.startsWith(space)) {
      continue;
    }
    const local = value.slice(space.length);
    if (local !== '' && !PLAIN_LOCAL.test(local)) {
      continue;
    }
    const said = `${name}:${local}`;
    if (!best || said.length < best.length) {
      best = said;
    }
  }
  return (
    best ||
    `<${value.replace(/[\u0000-\u0020<>"{}|^`\\]/g, char => `\\u${char.charCodeAt(0).toString(16).padStart(4, '0')}`)}>`
  );
}

/* a string between quotes, with what has to be escaped escaped; three quotes where it is several lines */
function quoted(value: string): string {
  if (/[\n\r]/.test(value) && !value.includes('"""') && !value.endsWith('"')) {
    return `"""${value.replace(/\\/g, '\\\\')}"""`;
  }
  return `"${value.replace(/[\\"\n\r\t]/g, char => present({ '\\': '\\\\', '"': '\\"', '\n': '\\n', '\r': '\\r', '\t': '\\t' }[char], "({ '\\\\': '\\\\\\\\', '\"': '\\\\\"', '\\n': '\\\\n', '\\r': '\\\\r', '\\..."))}"`;
}

/** A literal as Turtle writes it: a number or a boolean bare where it reads back as the same, else quoted. */
export function literalText(term: Extract<Term, { t: 'literal' }>, prefixes: Readonly<Record<string, string>>): string {
  if (term.lang) {
    return `${quoted(term.v)}@${term.lang}`;
  }
  if (term.dt === `${XSD}integer` && /^[+-]?[0-9]+$/.test(term.v)) {
    return term.v;
  }
  if (term.dt === `${XSD}decimal` && /^[+-]?[0-9]*\.[0-9]+$/.test(term.v)) {
    return term.v;
  }
  if (term.dt === `${XSD}boolean` && /^(true|false)$/.test(term.v)) {
    return term.v;
  }
  if (term.dt === `${XSD}double` && /^[+-]?(?:[0-9]+\.?[0-9]*|\.[0-9]+)[eE][+-]?[0-9]+$/.test(term.v)) {
    return term.v;
  }
  return term.dt ? `${quoted(term.v)}^^${iriText(term.dt, prefixes)}` : quoted(term.v);
}

/* what the triples of a text are, for writing: those of each subject, and how often each blank node is an object */
interface Writing {
  readonly prefixes: Readonly<Record<string, string>>;
  readonly of: ReadonlyMap<string, readonly Triple[]>;
  readonly named: ReadonlyMap<string, number>;
}

function writingOf(triples: readonly Triple[], prefixes: Readonly<Record<string, string>>): Writing {
  const of = new Map<string, Triple[]>();
  const named = new Map<string, number>();
  for (const triple of triples) {
    const key = termKey(triple.s);
    of.set(key, [...(of.get(key) ?? []), triple]);
    if (triple.o.t === 'blank') {
      named.set(triple.o.v, (named.get(triple.o.v) ?? 0) + 1);
    }
  }
  return { prefixes, of, named };
}

/* whether a blank node is written inside the one statement that names it: one triple names it */
const inside = (writing: Writing, term: Term): boolean => term.t === 'blank' && writing.named.get(term.v) === 1;

/* the members of a collection that starts at a blank node, where it is one written ( ... ): each node of it has
   rdf:first and rdf:rest alone, and one triple names it */
function membersOf(writing: Writing, start: Term, seen = new Set<string>()): Term[] | undefined {
  const members: Term[] = [];
  let node = start;
  while (!(node.t === 'iri' && node.v === RDF_NIL)) {
    if (node.t !== 'blank' || seen.has(node.v) || writing.named.get(node.v) !== 1) {
      return undefined;
    }
    seen.add(node.v);
    const own = writing.of.get(termKey(node)) ?? [];
    const first = own.filter(one => one.p === RDF_FIRST);
    const rest = own.filter(one => one.p === RDF_REST);
    if (own.length !== 2 || first.length !== 1 || rest.length !== 1) {
      return undefined;
    }
    members.push(present(first[0], 'first[0]').o);
    node = present(rest[0], 'rest[0]').o;
  }
  return members;
}

/* an object as it is written, on a line indented by level: a blank node one triple names inside it, its predicates two
   levels deeper and its ] one level deeper, and a collection as ( ... ) */
function objectText(writing: Writing, term: Term, level: number, seen: ReadonlySet<string>): string {
  if (term.t === 'iri') {
    return term.v === RDF_NIL ? '()' : iriText(term.v, writing.prefixes);
  }
  if (term.t === 'literal') {
    return literalText(term, writing.prefixes);
  }
  if (inside(writing, term) && !seen.has(term.v)) {
    const deeper = new Set([...seen, term.v]);
    const members = membersOf(writing, term);
    if (members) {
      return `( ${members.map(one => objectText(writing, one, level, deeper)).join(' ')} )`;
    }
    const own = writing.of.get(termKey(term)) ?? [];
    if (!own.length) {
      return '[]';
    }
    return `[ ${predicatesText(writing, own, level + 2, deeper)}\n${INDENT.repeat(level + 1)}]`;
  }
  return `_:${term.v.replace(/[^A-Za-z0-9_]/g, '_')}`;
}

/* the predicates of a subject and their objects, each predicate after the first on a line indented by level and each
   object after the first one level deeper: rdf:type first, as a, then the rest in the order they came */
function predicatesText(
  writing: Writing,
  triples: readonly Triple[],
  level: number,
  seen: ReadonlySet<string>,
): string {
  const order: string[] = [];
  const objects = new Map<string, Term[]>();
  for (const triple of triples) {
    if (!objects.has(triple.p)) {
      order.push(triple.p);
    }
    objects.set(triple.p, [...(objects.get(triple.p) ?? []), triple.o]);
  }
  order.sort((one, other) => Number(other === RDF_TYPE) - Number(one === RDF_TYPE));
  const indent = INDENT.repeat(level);
  return order
    .map((predicate, index) => {
      const verb = predicate === RDF_TYPE ? 'a' : iriText(predicate, writing.prefixes);
      const said = present(objects.get(predicate), 'objects .get(predicate)')
        .map(one => objectText(writing, one, level, seen))
        .join(` ,\n${indent}${INDENT}`);
      return `${index ? indent : ''}${verb} ${said}`;
    })
    .join(' ;\n');
}

/** A subject and its triples as one statement of Turtle, without the line after it. */
function statementText(subject: Term, triples: readonly Triple[], writing: Writing): string {
  const name =
    subject.t === 'iri' ? iriText(subject.v, writing.prefixes) : `_:${subject.v.replace(/[^A-Za-z0-9_]/g, '_')}`;
  if (subject.t === 'blank' && !writing.named.get(subject.v)) {
    return `[] ${predicatesText(writing, triples, 1, new Set([subject.v]))} .`;
  }
  return `${name} ${predicatesText(writing, triples, 1, new Set())} .`;
}

/* The subjects a text of these triples writes statements of, in the order they come: every IRI that is a subject, and
   every blank node that is not written inside another statement, as one no triple names. */
function topOf(writing: Writing, triples: readonly Triple[]): Term[] {
  const top = new Map<string, Term>();
  for (const triple of triples) {
    const key = termKey(triple.s);
    if (top.has(key)) {
      continue;
    }
    if (triple.s.t === 'blank' && writing.named.get(triple.s.v) === 1) {
      continue;
    }
    top.set(key, triple.s);
  }
  return [...top.values()];
}

/* every triple a statement of a subject writes: its own, and those of the blank nodes written inside it */
function ownedBy(writing: Writing, subject: Term, into: Triple[] = [], seen = new Set<string>()): Triple[] {
  const key = termKey(subject);
  if (seen.has(key)) {
    return into;
  }
  seen.add(key);
  for (const triple of writing.of.get(key) ?? []) {
    into.push(triple);
    if (inside(writing, triple.o)) {
      ownedBy(writing, triple.o, into, seen);
    }
  }
  return into;
}

/* the well-known prefixes a text may be written with beside those it declares: those whose names and IRIs it does not
   use for another */
function offeredPrefixes(declared: Readonly<Record<string, string>>): Record<string, string> {
  const spaces = new Set(Object.values(declared));
  return Object.fromEntries(
    Object.entries(WELL_KNOWN).filter(([name, space]) => !(name in declared) && !spaces.has(space)),
  );
}
/* those of the prefixes offered that statements written with them use */
function usedOf(offered: Readonly<Record<string, string>>, written: readonly string[]): Record<string, string> {
  return Object.fromEntries(
    Object.entries(offered).filter(([name]) =>
      written.some(text => new RegExp(`(^|[\\s(\\[,;^])${name}:`).test(text.replace(/"(?:[^"\\]|\\.)*"/g, '""'))),
    ),
  );
}

/* a piece of the text taken out, from where to where, and what goes there */
interface Splice {
  readonly from: number;
  readonly to: number;
  readonly put: string;
}

/* where a statement taken away ends: the spaces and the one line break after it too */
function endOfLine(text: string, at: number): number {
  let end = at;
  while (text[end] === ' ' || text[end] === '\t') {
    end++;
  }
  if (text[end] === '\r') {
    end++;
  }
  if (text[end] === '\n') {
    end++;
  }
  return end;
}

/* the blank lines left in a row by statements taken away, as one */
const tidied = (text: string): string => text.replace(/\n(?:[ \t]*\r?\n){2,}/g, '\n\n');

/** The text of a document with these triples instead of its own: what did not change is kept as it was written. */
export function rewritten(
  text: string,
  document: TurtleDocument,
  triples: readonly Triple[],
  /* the subjects that were renamed, each new key (termKey) with the old one, so that one is written where it was */
  renamed: ReadonlyMap<string, string> = new Map(),
): string {
  if (document.fault) {
    throw new Error(`The Turtle cannot be read at line ${document.fault.line}: ${document.fault.message}`);
  }
  const plain = writingOf(triples, document.prefixes);
  const newTop = topOf(plain, triples);
  const byStatement = new Map<number, Triple[]>();
  document.triples.forEach((triple, index) => {
    const owner = present(document.owners[index], 'document.owners[index]');
    byStatement.set(owner, [...(byStatement.get(owner) ?? []), triple]);
  });
  /* the statements of each subject as the text has them */
  const statementsOf = new Map<string, number[]>();
  document.statements.forEach((statement, index) => {
    if (!statement.subject) {
      return;
    }
    const key = termKey(statement.subject);
    statementsOf.set(key, [...(statementsOf.get(key) ?? []), index]);
  });
  /* a subject that was renamed takes the statements of the name it had, where that has none of its own now */
  const newKeys = new Set(newTop.map(termKey));
  for (const [to, from] of renamed) {
    const had = statementsOf.get(from);
    if (!had || statementsOf.has(to) || !newKeys.has(to) || newKeys.has(from)) {
      continue;
    }
    statementsOf.set(to, had);
    statementsOf.delete(from);
  }
  const signature = (list: readonly Triple[]): string => list.map(tripleKey).sort(textOrder).join('\n');
  /* the subjects written again or added: those whose triples are not the ones their statements hold */
  const changed = newTop.filter(subject => {
    const had = statementsOf.get(termKey(subject)) ?? [];
    return (
      !had.length ||
      signature(had.flatMap(index => byStatement.get(index) ?? [])) !== signature(ownedBy(plain, subject))
    );
  });
  const offered = offeredPrefixes(document.prefixes);
  const writing = writingOf(triples, { ...document.prefixes, ...offered });
  const splices: Splice[] = [];
  const appended: string[] = [];
  for (const subject of changed) {
    const key = termKey(subject);
    const had = statementsOf.get(key) ?? [];
    const written = statementText(subject, writing.of.get(key) ?? [], writing);
    if (!had.length) {
      appended.push(written);
      continue;
    }
    had.forEach((index, at) => {
      const statement = present(document.statements[index], 'document.statements[index]');
      splices.push(
        at === 0
          ? { from: statement.start, to: statement.end, put: written }
          : { from: statement.start, to: endOfLine(text, statement.end), put: '' },
      );
    });
  }
  const kept = new Set(newTop.map(termKey));
  for (const [key, indexes] of statementsOf) {
    if (kept.has(key)) {
      continue;
    }
    for (const index of indexes) {
      const statement = present(document.statements[index], 'document.statements[index]');
      splices.push({ from: statement.start, to: endOfLine(text, statement.end), put: '' });
    }
  }
  const added = usedOf(offered, [...appended, ...splices.map(one => one.put)]);
  const declarations = Object.entries(added).map(([name, space]) => `@prefix ${name}: <${space}> .`);
  if (declarations.length) {
    const last = [...document.statements].reverse().find(one => one.directive);
    const at = last ? endOfLine(text, last.end) : 0;
    const line = (last && text[at - 1] !== '\n' ? '\n' : '') + declarations.join('\n') + '\n';
    splices.push({ from: at, to: at, put: last ? line : line + (text.trim() ? '\n' : '') });
  }
  splices.sort((one, other) => other.from - one.from || other.to - one.to);
  let result = text;
  for (const splice of splices) {
    result = result.slice(0, splice.from) + splice.put + result.slice(splice.to);
  }
  if (!splices.length && !appended.length) {
    return text;
  }
  if (appended.length) {
    const body = result.replace(/\s*$/, '');
    result = (body ? body + '\n\n' : '') + appended.join('\n\n') + '\n';
  }
  return tidied(result);
}

/** A whole text of Turtle: its prefixes, then each subject as one statement, blank lines between them. */
export function turtleText(prefixes: Readonly<Record<string, string>>, triples: readonly Triple[]): string {
  const offered = offeredPrefixes(prefixes);
  const writing = writingOf(triples, { ...prefixes, ...offered });
  const body = topOf(writing, triples).map(subject =>
    statementText(subject, writing.of.get(termKey(subject)) ?? [], writing),
  );
  const head = Object.entries({ ...prefixes, ...usedOf(offered, body) }).map(
    ([name, space]) => `@prefix ${name}: <${space}> .`,
  );
  return [head.join('\n'), ...body].join('\n\n') + '\n';
}

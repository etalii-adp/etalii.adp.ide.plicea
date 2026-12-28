/* What is wrong in an OWL ontology's .ttl file, as its tool reads it: Turtle that does not read is an error at its line
   and column, and of the ontology what OWL 2 DL does not allow is an error and what it asks for and lacks a warning, each
   at the line of the statement it is in. The service checks it whenever the file changes, whoever changed it, and the
   Problems list what it finds; nothing of it keeps the file from opening. */
import type { Finding, FindingChecks } from '../../../../../../core/platform/service/statement';
import { lineOf, RDF_TYPE, type Triple } from '../../format/turtle';
import { valueFor } from '../../format/edit';
import {
  ONTOLOGY,
  OWL,
  SORT_NAMES,
  SUB_CLASS,
  EQUIVALENT_CLASS,
  ontologyOfText,
  type Ontology,
} from '../../format/owl';
import { shortName, usedAs } from '../../format/ontology-parts';
import { present } from '../../../../../../core/platform/present';

/* the line of the statement a triple is written in */
function lineOfTriple(text: string, ontology: Ontology, triple: Triple): number | undefined {
  const index = ontology.triples.indexOf(triple);
  const statement =
    index < 0
      ? undefined
      : ontology.turtle.statements[present(ontology.turtle.owners[index], 'ontology.turtle.owners[index]')];
  return statement ? lineOf(text, statement.start).line : undefined;
}

/* what is wrong in the triples of an ontology, each with the triple it is found at */
function faultsOf(
  ontology: Ontology,
): Array<{ message: string; severity: 'error' | 'warning'; at?: Triple | undefined }> {
  const found: Array<{ message: string; severity: 'error' | 'warning'; at?: Triple | undefined }> = [];
  const named = (value: string): string => shortName(ontology, value);
  const headers = ontology.triples.filter(one => one.p === RDF_TYPE && one.o.t === 'iri' && one.o.v === ONTOLOGY);
  if (!headers.length && ontology.triples.length) {
    found.push({
      message: 'it declares no ontology: OWL 2 asks for one subject typed owl:Ontology',
      severity: 'warning',
    });
  }
  if (headers.length > 1) {
    found.push({
      message: `it declares ${headers.length} ontologies: a file of OWL 2 holds one`,
      severity: 'warning',
      at: headers[1],
    });
  }
  /* an IRI that is an object and a data property at once is not OWL 2 DL */
  for (const entity of ontology.entities.values()) {
    if (entity.sorts.has('objectProperty') && entity.sorts.has('dataProperty')) {
      found.push({
        message: `${named(entity.iri)} is declared an object property and a data property: OWL 2 DL allows one of them`,
        severity: 'error',
        at: ontology.triples.find(one => one.s.t === 'iri' && one.s.v === entity.iri),
      });
    }
  }
  /* what is used as a class or a property without its declaration */
  for (const [value, sorts] of usedAs(ontology)) {
    const declared = ontology.entities.get(value)?.sorts;
    for (const sort of sorts) {
      if (declared?.has(sort) || (sort === 'objectProperty' && declared?.has('dataProperty'))) {
        continue;
      }
      if (sort === 'class' && declared?.has('datatype')) {
        continue;
      }
      found.push({
        message: `${named(value)} is used as ${SORT_NAMES[sort][0]
          .toLowerCase()
          .replace(/^([aeiou])/, 'an $1')
          .replace(/^(?!an )/, 'a ')} but not declared as one`,
        severity: 'warning',
        at: ontology.triples.find(
          one => (one.o.t === 'iri' && one.o.v === value) || (one.s.t === 'iri' && one.s.v === value),
        ),
      });
    }
  }
  for (const triple of ontology.triples) {
    const sorts = ontology.entities.get(triple.p)?.sorts;
    if (sorts?.has('objectProperty') && !sorts.has('dataProperty') && triple.o.t === 'literal') {
      found.push({
        message: `${named(triple.p)} is an object property, so its value is an individual, not the literal "${triple.o.v}"`,
        severity: 'warning',
        at: triple,
      });
    }
    if (sorts?.has('dataProperty') && !sorts.has('objectProperty') && triple.o.t === 'iri') {
      found.push({
        message: `${named(triple.p)} is a data property, so its value is a literal, not ${named(triple.o.v)}`,
        severity: 'warning',
        at: triple,
      });
    }
    if (sorts?.has('dataProperty') && triple.o.t === 'literal' && triple.s.t === 'iri') {
      try {
        valueFor(ontology, triple.p, triple.o.v);
      } catch (error) {
        found.push({ message: (error as Error).message.replace(/\.$/, ''), severity: 'warning', at: triple });
      }
    }
    if ((triple.p === SUB_CLASS || triple.p === EQUIVALENT_CLASS) && triple.o.t === 'literal') {
      found.push({
        message: `a class is not a literal: ${named(triple.p)} names a class or a class expression`,
        severity: 'error',
        at: triple,
      });
    }
    if (triple.p === RDF_TYPE && triple.o.t === 'iri' && triple.o.v === `${OWL}Restriction` && triple.s.t === 'blank') {
      const own = ontology.of.get(`_:${triple.s.v}`) ?? [];
      if (!own.some(one => one.p === `${OWL}onProperty`)) {
        found.push({
          message: 'a restriction names no property: it has no owl:onProperty',
          severity: 'warning',
          at: triple,
        });
      }
    }
  }
  return found;
}

export const checks: FindingChecks = ({ text }) => {
  const ontology = ontologyOfText(text);
  const fault = ontology.turtle.fault;
  if (fault) {
    return [
      {
        message: `The Turtle cannot be read: ${fault.message}`,
        severity: 'error',
        line: fault.line,
        column: fault.column,
      },
    ];
  }
  return faultsOf(ontology).map((one): Finding => {
    const line = one.at ? lineOfTriple(text, ontology, one.at) : undefined;
    return { message: one.message, severity: one.severity, ...(line ? { line } : {}) };
  });
};

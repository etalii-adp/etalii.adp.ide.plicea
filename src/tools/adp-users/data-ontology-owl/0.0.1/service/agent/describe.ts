/* What the agent is told of an ontology, and how it names an entity. */
import type { OwlText } from '../../document';
import {
  BUILT_IN_ANNOTATIONS,
  BUILT_IN_DATATYPES,
  COMMENT,
  DISJOINT_WITH,
  DOMAIN,
  EQUIVALENT_CLASS,
  type EntitySort,
  INVERSE_OF,
  LABEL,
  type Ontology,
  RANGE,
  SORTS,
  SORT_NAMES,
  SUB_CLASS,
  ontologyOfText,
} from '../../format/owl';
import type { AgentParameter } from '../../../../../../core/platform/service/agent';
import { textArg, textsArg } from '../../../../../../core/platform/service/agent-kit';
import { type Editing, addEntity, entityNamed, entityOrError, setAnnotation } from '../../format/entities';
import {
  assertionsOf,
  characteristicsOf,
  entitiesOf,
  namedOf,
  objectsOf,
  parentsOf,
  rootsOf,
  shortName,
  shownName,
  typesOf,
  unnamedOf,
} from '../../format/ontology-parts';
import { type Term, iri } from '../../format/turtle';
import { headerSubject } from '../../format/edit';
import { said } from '../../format/manchester';

export type Doc = OwlText;

/* the sorts as the agent names them */
const SORT_WORDS: Readonly<Record<string, EntitySort>> = {
  class: 'class',
  object_property: 'objectProperty',
  data_property: 'dataProperty',
  annotation_property: 'annotationProperty',
  individual: 'individual',
  datatype: 'datatype',
};
const SORT_ENUM = Object.keys(SORT_WORDS);
/* the relations set_relation sets, by the sort of the entity they are of */
export const RELATIONS = [
  'equivalent_to',
  'disjoint_with',
  'domain',
  'range',
  'inverse_of',
  'same_as',
  'different_from',
  'types',
] as const;
export type Relation = (typeof RELATIONS)[number];
/* the most lines the ontology is described in, so that a large one does not fill what the agent reads */
const MOST_LINES = 400;

export const entityParameter = (description: string): AgentParameter => ({
  type: 'string',
  minLength: 1,
  maxLength: 2048,
  description,
});

/* the sort an argument names */
export function sortArg(args: Readonly<Record<string, unknown>>): EntitySort {
  const sort = SORT_WORDS[textArg(args, 'sort')];
  if (!sort) {
    throw new Error(`sort is one of ${SORT_ENUM.join(', ')}.`);
  }
  return sort;
}

/* an entity of any sort, or of one, by what it is called */
export const named = (ontology: Ontology, name: string, sort?: EntitySort): string =>
  entityOrError(ontology, name, sort);

/* the one sort of an entity that has a hierarchy, or its first */
export function sortOf(ontology: Ontology, value: string): EntitySort {
  const sorts = ontology.entities.get(value)?.sorts;
  return SORTS.find(sort => sorts?.has(sort)) ?? 'class';
}

/* a class or a datatype a property ranges over or a restriction names: one of the ontology, or a datatype of XML Schema */
export function rangeOf(ontology: Ontology, name: string): string {
  const found = entityNamed(ontology, name);
  if (found) {
    return found;
  }
  const local = name.trim().replace(/^xsd:/, '');
  const datatype = BUILT_IN_DATATYPES.find(one => one.endsWith(`#${local}`));
  if (datatype) {
    return datatype;
  }
  throw new Error(`The ontology has no class or datatype "${name}", and XML Schema has no datatype of that name.`);
}

/* an annotation property by what it is called: label, comment, one OWL and SKOS know, or one of the ontology */
export function annotationOf(ontology: Ontology, name: string): string {
  const typed = name.trim();
  const short = typed.toLowerCase();
  if (short === 'label') {
    return LABEL;
  }
  if (short === 'comment') {
    return COMMENT;
  }
  const known = BUILT_IN_ANNOTATIONS.find(one => shortName(ontology, one).toLowerCase() === short || one === typed);
  if (known) {
    return known;
  }
  return named(ontology, typed, 'annotationProperty');
}

/* the subject of an annotation: the ontology itself, or an entity */
export const subjectOf = (editing: Editing, name: string): Term =>
  name.trim().toLowerCase() === 'ontology' ? headerSubject(editing) : iri(named(editing.ontology, name));

/** The ontology in words: its header, its classes as a hierarchy, its properties, its individuals. */
export function describe(doc: Doc): string {
  const ontology = ontologyOfText(doc);
  const fault = ontology.turtle.fault;
  if (fault) {
    return `Its Turtle cannot be read at line ${fault.line}, column ${fault.column}: ${fault.message}. Nothing of the ontology can be read until it is corrected as text.`;
  }
  const lines: string[] = [];
  const { header } = ontology;
  lines.push(
    header.iri
      ? `The ontology ${header.iri}${header.versionIri ? `, version ${header.versionIri}` : ''}.`
      : 'The file declares no ontology IRI.',
  );
  if (header.imports.length) {
    lines.push(`It imports ${header.imports.join(', ')}.`);
  }
  for (const annotation of header.annotations) {
    lines.push(`${shortName(ontology, annotation.property)}: ${said(ontology, annotation.value)}`);
  }
  lines.push(
    'It holds ' +
      SORTS.map(sort => {
        const count = entitiesOf(ontology, sort).length;
        return `${count} ${SORT_NAMES[sort][count === 1 ? 0 : 1].toLowerCase()}`;
      }).join(', ') +
      '.',
  );
  const name = (value: string): string => {
    const shown = shownName(ontology, value);
    const short = shortName(ontology, value);
    return shown === short ? short : `${shown} (${short})`;
  };
  lines.push('', 'Classes, each under its superclasses:');
  const tree = (value: string, depth: number, seen: Set<string>): void => {
    if (seen.has(value)) {
      return;
    }
    seen.add(value);
    const expressions = [
      ...unnamedOf(objectsOf(ontology, value, SUB_CLASS)).map(one => `subclass of ${said(ontology, one)}`),
      ...objectsOf(ontology, value, EQUIVALENT_CLASS).map(one => `equivalent to ${said(ontology, one)}`),
      ...namedOf(objectsOf(ontology, value, DISJOINT_WITH)).map(one => `disjoint with ${shortName(ontology, one)}`),
    ];
    lines.push(`${'  '.repeat(depth)}- ${name(value)}${expressions.length ? `: ${expressions.join('; ')}` : ''}`);
    for (const child of entitiesOf(ontology, 'class').filter(one =>
      parentsOf(ontology, one.iri, 'class').includes(value),
    )) {
      tree(child.iri, depth + 1, new Set(seen));
    }
  };
  for (const root of rootsOf(ontology, 'class')) {
    tree(root.iri, 0, new Set());
  }
  for (const sort of ['objectProperty', 'dataProperty', 'annotationProperty'] as const) {
    const all = entitiesOf(ontology, sort);
    if (!all.length) {
      continue;
    }
    lines.push('', `${SORT_NAMES[sort][1]}:`);
    for (const property of all) {
      const parts = [
        ...parentsOf(ontology, property.iri, sort).map(one => `sub-property of ${shortName(ontology, one)}`),
        ...objectsOf(ontology, property.iri, DOMAIN).map(one => `domain ${said(ontology, one)}`),
        ...objectsOf(ontology, property.iri, RANGE).map(one => `range ${said(ontology, one)}`),
        ...namedOf(objectsOf(ontology, property.iri, INVERSE_OF)).map(one => `inverse of ${shortName(ontology, one)}`),
        ...characteristicsOf(ontology, property.iri).map(one => one.toLowerCase()),
      ];
      lines.push(`- ${name(property.iri)}${parts.length ? `: ${parts.join(', ')}` : ''}`);
    }
  }
  const individuals = entitiesOf(ontology, 'individual');
  if (individuals.length) {
    lines.push('', 'Individuals:');
    for (const individual of individuals) {
      const { object, data } = assertionsOf(ontology, individual.iri);
      const parts = [
        ...typesOf(ontology, individual.iri).map(one => `a ${shortName(ontology, one)}`),
        ...[...object, ...data].map(one => `${shortName(ontology, one.p)} ${said(ontology, one.o)}`),
      ];
      lines.push(`- ${name(individual.iri)}${parts.length ? `: ${parts.join(', ')}` : ''}`);
    }
  }
  const datatypes = entitiesOf(ontology, 'datatype');
  if (datatypes.length) {
    lines.push('', `Datatypes: ${datatypes.map(one => name(one.iri)).join(', ')}.`);
  }
  return lines.length > MOST_LINES
    ? [...lines.slice(0, MOST_LINES), `… and ${lines.length - MOST_LINES} more lines.`].join('\n')
    : lines.join('\n');
}

/* adds one entity as add_entity and import_entities say it; answers its IRI */
export function addOne(editing: Editing, args: Readonly<Record<string, unknown>>): string {
  const sort = sortArg(args);
  const ontology = editing.now();
  const parentName = textArg(args, 'parent', true);
  const parent = parentName ? named(ontology, parentName, sort === 'individual' ? 'class' : sort) : undefined;
  const types = textsArg(args, 'types').map(one => named(ontology, one, 'class'));
  const label = textArg(args, 'label', true);
  const value = addEntity(editing, sort, textArg(args, 'name'), {
    ...(parent && sort !== 'individual' ? { parent } : {}),
    types: sort === 'individual' ? [...(parent ? [parent] : []), ...types] : [],
    ...(label ? { label } : {}),
  });
  const comment = textArg(args, 'comment', true);
  if (comment) {
    setAnnotation(editing, iri(value), COMMENT, comment, 'en');
  }
  return value;
}

export const ENTITY_PROPERTIES: Readonly<Record<string, AgentParameter>> = {
  sort: { type: 'string', enum: SORT_ENUM, description: 'What the entity is.' },
  name: entityParameter(
    "Its name: a local name (Pump, feedsInto), which makes its IRI in the ontology's namespace, a prefixed name of a declared prefix, or a whole IRI. A name of several words becomes its label as well.",
  ),
  parent: {
    type: 'string',
    maxLength: 2048,
    description: 'For a class or a property: its superclass or super-property. For an individual: the class it is of.',
  },
  types: {
    type: 'array',
    items: { type: 'string', minLength: 1 },
    maxItems: 20,
    description: 'For an individual: the classes it is of, beside the one in parent.',
  },
  label: {
    type: 'string',
    maxLength: 500,
    description: 'Its label (rdfs:label) in English, where it is not its name.',
  },
  comment: { type: 'string', maxLength: 5000, description: 'What it is, as its comment (rdfs:comment) in English.' },
};

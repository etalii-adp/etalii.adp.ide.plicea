/* What an OWL ontology offers the agent a person set (src/core/platform/service/agent.ts): the ontology in words, its
   header, its classes as a hierarchy, its properties with their domains, ranges and characteristics, and its
   individuals with their types and assertions, and the functions that change it as the designer does (model/edit.ts):
   entities added, renamed and taken away, annotations, parents, relations, restrictions, characteristics and
   assertions. An entity is named by its IRI, its prefixed name, its local name or its label. Each argument is held to
   its type before a function runs; what only the ontology can say, as whether a class is there, is said in an Error. */
import type { AgentForm, AgentFunction, AgentParameter } from '../../../../../../core/platform/service/agent';
import {
  agentFunction as fn,
  numberArg,
  textArg,
  textsArg,
  withMeta,
} from '../../../../../../core/platform/service/agent-kit';
import type { OwlText } from '../../document';
import { iri, RDF_TYPE, type Term } from '../../format/turtle';
import {
  BUILT_IN_ANNOTATIONS,
  BUILT_IN_DATATYPES,
  CHARACTERISTICS,
  COMMENT,
  DECLARES,
  DIFFERENT_FROM,
  DISJOINT_WITH,
  DOMAIN,
  EQUIVALENT_CLASS,
  EQUIVALENT_PROPERTY,
  INVERSE_OF,
  LABEL,
  OWL,
  RANGE,
  SAME_AS,
  SUB_CLASS,
  SORTS,
  SORT_NAMES,
  PARENT_OF,
  assertionsOf,
  characteristicsOf,
  entitiesOf,
  objectsOf,
  ontologyOfText,
  parentsOf,
  rootsOf,
  shownName,
  shortName,
  typesOf,
  unnamedOf,
  namedOf,
  type EntitySort,
  type Ontology,
} from '../../model/owl';
import { said } from '../../model/manchester';
import type { Editing } from '../../model/edit';
import {
  QUANTIFIERS,
  addAnnotation,
  addAssertion,
  addEntity,
  addRestriction,
  edited,
  entityNamed,
  entityOrError,
  headerSubject,
  iriFor,
  removeEntity,
  renameEntity,
  setAnnotation,
  setCharacteristic,
  setHeader,
  setNamed,
  valueFor,
  type Quantifier,
} from '../../model/edit';
import { meta } from './meta';
import { present } from '../../../../../../core/platform/present';

type Doc = OwlText;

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
const RELATIONS = [
  'equivalent_to',
  'disjoint_with',
  'domain',
  'range',
  'inverse_of',
  'same_as',
  'different_from',
  'types',
] as const;
type Relation = (typeof RELATIONS)[number];
/* the most lines the ontology is described in, so that a large one does not fill what the agent reads */
const MOST_LINES = 400;

const entityParameter = (description: string): AgentParameter => ({
  type: 'string',
  minLength: 1,
  maxLength: 2048,
  description,
});

/* the sort an argument names */
function sortArg(args: Readonly<Record<string, unknown>>): EntitySort {
  const sort = SORT_WORDS[textArg(args, 'sort')];
  if (!sort) {
    throw new Error(`sort is one of ${SORT_ENUM.join(', ')}.`);
  }
  return sort;
}

/* an entity of any sort, or of one, by what it is called */
const named = (ontology: Ontology, name: string, sort?: EntitySort): string => entityOrError(ontology, name, sort);

/* the one sort of an entity that has a hierarchy, or its first */
function sortOf(ontology: Ontology, value: string): EntitySort {
  const sorts = ontology.entities.get(value)?.sorts;
  return SORTS.find(sort => sorts?.has(sort)) ?? 'class';
}

/* a class or a datatype a property ranges over or a restriction names: one of the ontology, or a datatype of XML Schema */
function rangeOf(ontology: Ontology, name: string): string {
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
function annotationOf(ontology: Ontology, name: string): string {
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
const subjectOf = (editing: Editing, name: string): Term =>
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
function addOne(editing: Editing, args: Readonly<Record<string, unknown>>): string {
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

const ENTITY_PROPERTIES: Readonly<Record<string, AgentParameter>> = {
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

export const functions: ReadonlyArray<AgentFunction<Doc>> = [
  fn(
    'add_entity',
    'Adds a class, an object property, a data property, an annotation property, an individual or a datatype to the ontology.',
    ENTITY_PROPERTIES,
    ['sort', 'name'],
    (before, args) => {
      let value = '';
      const document = edited(before, editing => void (value = addOne(editing, args)));
      return { document, said: `It has ${value} now.`, label: `Add ${SORT_NAMES[sortArg(args)][0]}` };
    },
  ),
  fn(
    'import_entities',
    'Adds many entities at once, in the order given, so that an entity may name one added before it as its parent or type.',
    {
      entities: {
        type: 'array',
        minItems: 1,
        maxItems: 500,
        description: 'The entities, each as add_entity takes one.',
        items: { type: 'object', properties: ENTITY_PROPERTIES, required: ['sort', 'name'] },
      },
    },
    ['entities'],
    (before, args) => {
      const list = args.entities as ReadonlyArray<Readonly<Record<string, unknown>>>;
      const refused: string[] = [];
      let added = 0;
      const document = edited(before, editing => {
        for (const [index, one] of list.entries()) {
          try {
            addOne(editing, one);
            added++;
          } catch (error) {
            refused.push(`entity ${index + 1}: ${(error as Error).message}`);
          }
        }
      });
      if (!added) {
        throw new Error(`Nothing was added. ${refused.join(' ')}`);
      }
      return {
        document,
        said: `${added} added.${refused.length ? ` Not added: ${refused.join(' ')}` : ''}`,
        label: 'Import entities',
      };
    },
  ),
  fn(
    'rename_entity',
    'Gives an entity another IRI, made of a new name as add_entity makes one, in every statement that names it. Its label is not changed: set_annotation changes that.',
    {
      entity: entityParameter('The entity, by its IRI, prefixed name, local name or label.'),
      name: entityParameter('Its new name or IRI.'),
    },
    ['entity', 'name'],
    (before, args) => {
      let to = '';
      const document = edited(before, editing => {
        const from = named(editing.ontology, textArg(args, 'entity'));
        to = iriFor(editing, textArg(args, 'name'));
        renameEntity(editing, from, to);
      });
      return { document, said: `It is ${to} now.`, label: 'Rename entity' };
    },
  ),
  fn(
    'remove_entity',
    'Takes an entity away, with every statement that names it and every class expression that names it.',
    { entity: entityParameter('The entity, by its IRI, prefixed name, local name or label.') },
    ['entity'],
    (before, args) => {
      let value = '';
      const document = edited(before, editing => {
        value = named(editing.ontology, textArg(args, 'entity'));
        removeEntity(editing, value);
      });
      return { document, said: `${value} is taken away.`, label: 'Remove entity' };
    },
  ),
  fn(
    'set_annotation',
    'Sets an annotation of an entity, or of the ontology itself, in one language: its value in that language is replaced, and an empty value takes it away.',
    {
      entity: entityParameter('The entity, or "ontology" for the ontology itself.'),
      property: entityParameter(
        'The annotation property: label, comment, one of OWL, RDFS, SKOS or Dublin Core by its prefixed name (skos:definition), or one of the ontology.',
      ),
      value: { type: 'string', maxLength: 10000, description: 'Its value; empty to take it away.' },
      language: {
        type: 'string',
        maxLength: 20,
        description: 'Its language tag (en, nl); none for a value of no language.',
      },
    },
    ['entity', 'property', 'value'],
    (before, args) => {
      const document = edited(before, editing => {
        setAnnotation(
          editing,
          subjectOf(editing, textArg(args, 'entity')),
          annotationOf(editing.ontology, textArg(args, 'property')),
          typeof args.value === 'string' ? args.value : '',
          textArg(args, 'language', true) || undefined,
        );
      });
      return { document, said: 'The annotation is set.', label: 'Set annotation' };
    },
  ),
  fn(
    'add_annotation',
    'Adds a value of an annotation to an entity or to the ontology itself, beside the values it has: a literal, or an IRI where the value is one.',
    {
      entity: entityParameter('The entity, or "ontology" for the ontology itself.'),
      property: entityParameter('The annotation property, as set_annotation names it.'),
      value: {
        type: 'string',
        minLength: 1,
        maxLength: 10000,
        description: 'Its value: a text, or an IRI (https://…).',
      },
      language: { type: 'string', maxLength: 20, description: 'The language tag of a text (en, nl).' },
    },
    ['entity', 'property', 'value'],
    (before, args) => {
      const document = edited(before, editing => {
        addAnnotation(
          editing,
          subjectOf(editing, textArg(args, 'entity')),
          annotationOf(editing.ontology, textArg(args, 'property')),
          textArg(args, 'value'),
          textArg(args, 'language', true) || undefined,
        );
      });
      return { document, said: 'The annotation is added.', label: 'Add annotation' };
    },
  ),
  fn(
    'set_parents',
    'Sets the named superclasses of a class, or the super-properties of a property; its class expressions stay.',
    {
      entity: entityParameter('The class or property.'),
      parents: {
        type: 'array',
        items: { type: 'string', minLength: 1 },
        maxItems: 50,
        description: 'Its parents, of its own sort; none puts it at the top.',
      },
    },
    ['entity', 'parents'],
    (before, args) => {
      const document = edited(before, editing => {
        const value = named(editing.ontology, textArg(args, 'entity'));
        const sort = sortOf(editing.ontology, value);
        const by = PARENT_OF[sort];
        if (!by) {
          throw new Error(
            `${shortName(editing.ontology, value)} is ${SORT_NAMES[sort][0].toLowerCase()}, which has no parents.`,
          );
        }
        const parents = textsArg(args, 'parents').map(one => named(editing.ontology, one, sort));
        if (parents.includes(value)) {
          throw new Error('An entity is not its own parent.');
        }
        setNamed(editing, value, by, parents);
      });
      return { document, said: 'Its parents are set.', label: 'Set parents' };
    },
  ),
  fn(
    'set_relation',
    'Sets the named entities a class, property or individual is related to by one relation, replacing those it had: equivalent_to and disjoint_with (classes and properties), domain and range (properties), inverse_of (object properties), same_as, different_from and types (individuals). A range of a data property is a datatype (xsd:string, xsd:integer, or one of the ontology).',
    {
      entity: entityParameter('The class, property or individual.'),
      relation: { type: 'string', enum: RELATIONS, description: 'The relation.' },
      values: {
        type: 'array',
        items: { type: 'string', minLength: 1 },
        maxItems: 50,
        description: 'What it is related to; none takes them all away.',
      },
    },
    ['entity', 'relation', 'values'],
    (before, args) => {
      const relation = textArg(args, 'relation') as Relation;
      if (!RELATIONS.includes(relation)) {
        throw new Error(`relation is one of ${RELATIONS.join(', ')}.`);
      }
      const document = edited(before, editing => {
        const ontology = editing.ontology;
        const value = named(ontology, textArg(args, 'entity'));
        const sort = sortOf(ontology, value);
        const property = sort === 'objectProperty' || sort === 'dataProperty' || sort === 'annotationProperty';
        const values = textsArg(args, 'values');
        const among = (of: EntitySort): string[] => values.map(one => named(ontology, one, of));
        if (relation === 'types') {
          if (sort !== 'individual') {
            throw new Error('types is a relation of an individual.');
          }
          setNamed(editing, value, RDF_TYPE, among('class'), one => !ontology.entities.get(one)?.sorts.has('class'));
          return;
        }
        if (relation === 'same_as' || relation === 'different_from') {
          setNamed(editing, value, relation === 'same_as' ? SAME_AS : DIFFERENT_FROM, among('individual'));
          return;
        }
        if (relation === 'domain' || relation === 'range') {
          if (!property) {
            throw new Error(`${relation} is a relation of a property.`);
          }
          const targets =
            relation === 'range' && sort === 'dataProperty'
              ? values.map(one => rangeOf(ontology, one))
              : among('class');
          setNamed(editing, value, relation === 'domain' ? DOMAIN : RANGE, targets);
          return;
        }
        if (relation === 'inverse_of') {
          if (sort !== 'objectProperty') {
            throw new Error('inverse_of is a relation of an object property.');
          }
          setNamed(editing, value, INVERSE_OF, among('objectProperty'));
          return;
        }
        const predicate =
          relation === 'equivalent_to'
            ? property
              ? EQUIVALENT_PROPERTY
              : EQUIVALENT_CLASS
            : property
              ? `${OWL}propertyDisjointWith`
              : DISJOINT_WITH;
        setNamed(editing, value, predicate, among(sort));
      });
      return { document, said: 'The relation is set.', label: 'Set relation' };
    },
  ),
  fn(
    'add_restriction',
    'Adds a restriction to a class as a superclass, or as an equivalent class: what its members have of a property, in the Manchester syntax "property some Class", "property only Class", "property value individual-or-literal", "property min|max|exactly n [Class]".',
    {
      class: entityParameter('The class.'),
      property: entityParameter('The object or data property it restricts.'),
      quantifier: { type: 'string', enum: QUANTIFIERS, description: 'some, only, value, min, max or exactly.' },
      filler: {
        type: 'string',
        maxLength: 2048,
        description:
          'A class or datatype (some, only, and qualifies min, max and exactly), or an individual or a literal value (value).',
      },
      count: { type: 'integer', minimum: 0, maximum: 1000000, description: 'The number of min, max and exactly.' },
      equivalent: { type: 'boolean', description: 'true to add it as an equivalent class rather than a superclass.' },
    },
    ['class', 'property', 'quantifier'],
    (before, args) => {
      const quantifier = textArg(args, 'quantifier') as Quantifier;
      if (!QUANTIFIERS.includes(quantifier)) {
        throw new Error(`quantifier is one of ${QUANTIFIERS.join(', ')}.`);
      }
      const document = edited(before, editing => {
        const ontology = editing.ontology;
        const value = named(ontology, textArg(args, 'class'), 'class');
        const property = named(ontology, textArg(args, 'property'));
        const data = ontology.entities.get(property)?.sorts.has('dataProperty') ?? false;
        const fillerName = textArg(args, 'filler', true);
        let filler: Term | undefined;
        if (fillerName) {
          filler =
            quantifier === 'value'
              ? data
                ? valueFor(ontology, property, fillerName)
                : iri(named(ontology, fillerName, 'individual'))
              : iri(data ? rangeOf(ontology, fillerName) : named(ontology, fillerName, 'class'));
        }
        addRestriction(editing, value, {
          property,
          quantifier,
          ...(filler ? { filler } : {}),
          ...(numberArg(args, 'count', true) !== undefined
            ? { count: present(numberArg(args, 'count', true), "numberArg(args, 'count', true)") }
            : {}),
          equivalent: args.equivalent === true,
        });
      });
      return { document, said: 'The restriction is added.', label: 'Add restriction' };
    },
  ),
  fn(
    'remove_class_expression',
    'Takes a class expression away from a class: a superclass or an equivalent class that is a restriction, an intersection, a union or another expression, named as describe says it.',
    {
      class: entityParameter('The class.'),
      expression: {
        type: 'string',
        minLength: 1,
        maxLength: 4000,
        description: 'The expression, as the description of the ontology says it (feeds some Line).',
      },
    },
    ['class', 'expression'],
    (before, args) => {
      const document = edited(before, editing => {
        const ontology = editing.ontology;
        const value = named(ontology, textArg(args, 'class'), 'class');
        const wanted = textArg(args, 'expression').replace(/\s+/g, ' ').toLowerCase();
        const found = editing.triples.find(
          one =>
            one.s.t === 'iri' &&
            one.s.v === value &&
            (one.p === SUB_CLASS || one.p === EQUIVALENT_CLASS) &&
            one.o.t === 'blank' &&
            said(ontology, one.o).replace(/\s+/g, ' ').toLowerCase() === wanted,
        );
        if (!found) {
          throw new Error(`${shortName(ontology, value)} has no class expression "${textArg(args, 'expression')}".`);
        }
        editing.dropWith(found);
      });
      return { document, said: 'The class expression is taken away.', label: 'Remove class expression' };
    },
  ),
  fn(
    'set_characteristics',
    'Sets the characteristics of an object or a data property, replacing those it had: a data property can only be functional.',
    {
      property: entityParameter('The object or data property.'),
      characteristics: {
        type: 'array',
        items: { type: 'string', enum: CHARACTERISTICS.map(([name]) => name.toLowerCase().replace(/ /g, '_')) },
        maxItems: CHARACTERISTICS.length,
        description: 'Its characteristics; none takes them all away.',
      },
    },
    ['property', 'characteristics'],
    (before, args) => {
      const document = edited(before, editing => {
        const value = named(editing.ontology, textArg(args, 'property'));
        const sort = sortOf(editing.ontology, value);
        const wanted = new Set(textsArg(args, 'characteristics').map(one => one.replace(/_/g, ' ')));
        for (const [name, , sorts] of CHARACTERISTICS) {
          const on = wanted.has(name.toLowerCase());
          if (on && !sorts.includes(sort)) {
            throw new Error(`A ${SORT_NAMES[sort][0].toLowerCase()} cannot be ${name.toLowerCase()}.`);
          }
          if (sorts.includes(sort)) {
            setCharacteristic(editing, value, name, on);
          }
        }
      });
      return { document, said: 'Its characteristics are set.', label: 'Set characteristics' };
    },
  ),
  fn(
    'add_assertion',
    'Says an individual has a value of a property: another individual for an object property, a value of the range of a data property.',
    {
      individual: entityParameter('The individual.'),
      property: entityParameter('The object or data property.'),
      value: {
        type: 'string',
        minLength: 1,
        maxLength: 10000,
        description: 'The individual it is related to, or the value.',
      },
    },
    ['individual', 'property', 'value'],
    (before, args) => {
      const document = edited(before, editing => {
        addAssertion(
          editing,
          named(editing.ontology, textArg(args, 'individual'), 'individual'),
          named(editing.ontology, textArg(args, 'property')),
          textArg(args, 'value'),
        );
      });
      return { document, said: 'The assertion is added.', label: 'Add assertion' };
    },
  ),
  fn(
    'remove_assertion',
    'Takes away what an individual is said to have of a property: one value where it is given, else every value.',
    {
      individual: entityParameter('The individual.'),
      property: entityParameter('The object or data property.'),
      value: { type: 'string', maxLength: 10000, description: 'The one value to take away; none takes them all.' },
    },
    ['individual', 'property'],
    (before, args) => {
      const document = edited(before, editing => {
        const ontology = editing.ontology;
        const individual = named(ontology, textArg(args, 'individual'), 'individual');
        const property = named(ontology, textArg(args, 'property'));
        const value = textArg(args, 'value', true);
        const target = value ? (entityNamed(ontology, value, 'individual') ?? value) : undefined;
        const before = editing.triples.length;
        editing.drop(
          one =>
            one.s.t === 'iri' &&
            one.s.v === individual &&
            one.p === property &&
            (target === undefined || one.o.v === target),
        );
        if (editing.triples.length === before) {
          throw new Error(`${shortName(ontology, individual)} has no such value of ${shortName(ontology, property)}.`);
        }
      });
      return { document, said: 'The assertion is taken away.', label: 'Remove assertion' };
    },
  ),
  fn(
    'set_ontology',
    'Sets the IRI of the ontology itself, its version IRI or what it imports.',
    {
      iri: { type: 'string', maxLength: 2048, description: 'Its IRI (http://example.org/grid).' },
      version_iri: { type: 'string', maxLength: 2048, description: 'Its version IRI; empty takes it away.' },
      imports: {
        type: 'array',
        items: { type: 'string', minLength: 1 },
        maxItems: 50,
        description: 'The IRIs of the ontologies it imports, replacing those it had.',
      },
    },
    [],
    (before, args) => {
      const document = edited(before, editing => {
        setHeader(editing, {
          ...(textArg(args, 'iri', true) ? { iri: textArg(args, 'iri') } : {}),
          ...(typeof args.version_iri === 'string' ? { versionIri: args.version_iri } : {}),
          ...(Array.isArray(args.imports) ? { imports: textsArg(args, 'imports') } : {}),
        });
      });
      return { document, said: 'The ontology is set.', label: 'Set ontology' };
    },
  ),
];

/* the declaration of each sort, so that the agent is told how an entity is declared */
const DECLARED = SORTS.map(
  sort =>
    `${SORT_NAMES[sort][0].toLowerCase()} (${DECLARES[sort].replace(/^.*[#/]/, 'owl:').replace('owl:Datatype', 'rdfs:Datatype')})`,
).join(', ');

export const agent: AgentForm<Doc> = {
  name: 'owl-ontology',
  about: `An OWL ontology is a .ttl file of Turtle that holds one ontology of OWL 2, as Protégé edits one: its entities, each a ${DECLARED}, with annotations (labels, comments), superclasses and class expressions, property domains, ranges and characteristics, and individuals with their types and property assertions. Entities are named by IRI, prefixed name, local name or label. Change it with these functions rather than by rewriting its text: only the statements a function changes are written again.`,
  read: source => source,
  write: doc => doc,
  describe,
  functions: withMeta(functions, meta),
};

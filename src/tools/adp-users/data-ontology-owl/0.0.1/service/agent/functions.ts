/* What the agent can do with an ontology. */
import type { AgentFunction } from '../../../../../../core/platform/service/agent';
import { type Doc, RELATIONS, type Relation, entityParameter, named, rangeOf, sortOf } from './describe';
import { agentFunction as fn, numberArg, textArg, textsArg } from '../../../../../../core/platform/service/agent-kit';
import { edited, entityNamed } from '../../format/entities';
import { PARENT_OF, shortName } from '../../format/ontology-parts';
import {
  CHARACTERISTICS,
  DIFFERENT_FROM,
  DISJOINT_WITH,
  DOMAIN,
  EQUIVALENT_CLASS,
  EQUIVALENT_PROPERTY,
  type EntitySort,
  INVERSE_OF,
  OWL,
  RANGE,
  SAME_AS,
  SORT_NAMES,
  SUB_CLASS,
} from '../../format/owl';
import {
  QUANTIFIERS,
  type Quantifier,
  addAssertion,
  addRestriction,
  setCharacteristic,
  setHeader,
  setNamed,
  valueFor,
} from '../../format/edit';
import { RDF_TYPE, type Term, iri } from '../../format/turtle';
import { present } from '../../../../../../core/platform/present';
import { said } from '../../format/manchester';
import { entities } from './entity-functions';

const meaning: ReadonlyArray<AgentFunction<Doc>> = [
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

export const functions: ReadonlyArray<AgentFunction<Doc>> = [...entities, ...meaning];

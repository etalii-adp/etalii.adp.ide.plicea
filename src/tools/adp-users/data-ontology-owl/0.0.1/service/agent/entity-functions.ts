/* What the agent can do with the entities of an ontology and their annotations. */
import type { AgentFunction } from '../../../../../../core/platform/service/agent';
import {
  type Doc,
  ENTITY_PROPERTIES,
  addOne,
  annotationOf,
  entityParameter,
  named,
  sortArg,
  subjectOf,
} from './describe';
import { agentFunction as fn, textArg } from '../../../../../../core/platform/service/agent-kit';
import { edited, iriFor, removeEntity, renameEntity, setAnnotation } from '../../format/entities';
import { SORT_NAMES } from '../../format/owl';
import { addAnnotation } from '../../format/edit';

export const entities: ReadonlyArray<AgentFunction<Doc>> = [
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
];

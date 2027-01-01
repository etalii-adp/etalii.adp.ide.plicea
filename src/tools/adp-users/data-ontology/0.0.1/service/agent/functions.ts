/* The functions with which the agent changes an ontology model, as a person does on the diagram and in the
   Properties. */
import { nth } from '../../../../../../core/platform/present';
import type { AgentFunction } from '../../../../../../core/platform/service/agent';
import {
  copyOf,
  agentFunction as fn,
  namedIn,
  numberArg,
  textArg,
} from '../../../../../../core/platform/service/agent-kit';
import { ATTRIBUTE_TYPES, type OntologyDocument } from '../../document';
import {
  addAttribute,
  addType,
  attributeElement,
  attributesOf,
  relate,
  relationElement,
  removeElements,
  setAttribute,
  setType,
  typeElement,
  typeIn,
} from '../../format/operations';
import { placesOf } from '../../format/places';

type Args = Readonly<Record<string, unknown>>;
const TYPE = { type: 'string', description: 'The entity type, by its name or its id.' } as const;
const NAME = { type: 'string', description: 'What the entity type is called, as Meter.' } as const;
const X = { type: 'number', minimum: 0, description: 'How far it stands from the left of the diagram.' } as const;
const Y = { type: 'number', minimum: 0, description: 'How far it stands from the top of the diagram.' } as const;
const DEFINED_IN = {
  type: 'string',
  description: 'The name of the ontology model it is defined in, where it only stands here for it; "" for this one.',
} as const;
const ATTRIBUTE = { type: 'string', description: 'The attribute, by its name.' } as const;
const ATTRIBUTE_NAME = { type: 'string', description: 'What the attribute is called, as serialNumber.' } as const;
const DATA_TYPE = {
  type: 'string',
  description: `Its data type: ${ATTRIBUTE_TYPES.join(', ')}, or the values it can have, as "1 | 3".`,
} as const;
const REQUIRED = { type: 'boolean', description: 'Whether every thing of the type has it.' } as const;
const LABEL = { type: 'string', description: 'What the relation is called, as measuredBy.' } as const;

const findType = (doc: OntologyDocument, named: string): string =>
  nth(
    nth(
      Object.entries(doc.entities),
      namedIn(
        Object.entries(doc.entities),
        named,
        'entity type',
        one => one[0],
        one => one[1].name,
      ),
    ),
    0,
  ) as string;
const findAttribute = (doc: OntologyDocument, id: string, named: string): number =>
  namedIn(
    attributesOf(typeIn(doc, id)),
    named,
    'attribute',
    () => undefined,
    one => one.name,
  );
/* refuses a name another one has: two of one name cannot be told apart */
function free(names: readonly string[], name: string, what: string, own?: string): void {
  if (names.some(one => one !== own && one.toLowerCase() === name.toLowerCase())) {
    throw new Error(`There is ${what} called "${name}" already.`);
  }
}
const typeNames = (doc: OntologyDocument): string[] => Object.values(doc.entities).map(type => type.name);
const attributeNames = (doc: OntologyDocument, id: string): string[] =>
  attributesOf(typeIn(doc, id)).map(one => one.name);
/* the attributes of an entity type of another model are that model's to change */
function own(doc: OntologyDocument, id: string): void {
  const { ext, name } = typeIn(doc, id);
  if (ext) {
    throw new Error(`"${name}" is defined in "${ext}": its attributes are changed there.`);
  }
}
function place(doc: OntologyDocument, id: string, args: Args): void {
  const [x, y] = [numberArg(args, 'x'), numberArg(args, 'y')];
  const now = placesOf(doc).get(id);
  if (x !== undefined || y !== undefined) {
    setType(doc, id, { at: { x: x ?? now?.x ?? 0, y: y ?? now?.y ?? 0 } });
  }
}
/* the relation between two entity types, by what it is called where there are more */
function findRelation(doc: OntologyDocument, args: Args): number {
  const [from, to] = [findType(doc, textArg(args, 'from')), findType(doc, textArg(args, 'to'))];
  const label = args.label === undefined ? undefined : textArg(args, 'label', true);
  const found = doc.relations.flatMap((one, at) =>
    one[0] === from && one[1] === to && (label === undefined || one[2] === label) ? [at] : [],
  );
  if (found.length > 1) {
    throw new Error('There are more relations between the two: say which with its label.');
  }
  if (!found.length) {
    throw new Error('There is no such relation.');
  }
  return nth(found, 0);
}
const said = (doc: OntologyDocument, at: number): string => {
  const [from, to, label] = nth(doc.relations, at);
  return `"${typeIn(doc, from).name}" ${label || 'relates to'} "${typeIn(doc, to).name}"`;
};
const ofAttribute = (args: Args) => ({
  type: textArg(args, 'type', true) || undefined,
  required: args.required as boolean | undefined,
});

export const functions: ReadonlyArray<AgentFunction<OntologyDocument>> = [
  fn(
    'add_entity_type',
    'Adds an entity type with its attributes, at a place of the diagram or under the others.',
    {
      name: NAME,
      attributes: {
        type: 'array',
        description: 'Its attributes, in their order.',
        items: {
          type: 'object',
          properties: { name: ATTRIBUTE_NAME, type: DATA_TYPE, required: REQUIRED },
          required: ['name', 'type'],
        },
      },
      defined_in: DEFINED_IN,
      x: X,
      y: Y,
    },
    ['name'],
    (before, args) => {
      const document = copyOf(before);
      const name = textArg(args, 'name');
      free(typeNames(document), name, 'an entity type');
      const id = addType(document, { name });
      for (const one of (args.attributes ?? []) as readonly Args[]) {
        const attribute = textArg(one, 'name');
        free(attributeNames(document, id), attribute, 'an attribute');
        addAttribute(document, id, {
          name: attribute,
          type: textArg(one, 'type'),
          required: one.required === true,
        });
      }
      setType(document, id, { definedIn: textArg(args, 'defined_in', true) });
      place(document, id, args);
      return { document, said: `Added "${name}" (id ${id}).`, label: 'Add Entity Type' };
    },
  ),
  fn(
    'set_entity_type',
    'Changes the name of an entity type, its place, or the model it is defined in. What is left out stays as it is.',
    { entity_type: TYPE, name: NAME, defined_in: DEFINED_IN, x: X, y: Y },
    ['entity_type'],
    (before, args) => {
      const document = copyOf(before);
      const id = findType(document, textArg(args, 'entity_type'));
      const name = textArg(args, 'name', true);
      if (name) {
        free(typeNames(document), name, 'an entity type', typeIn(document, id).name);
      }
      setType(document, id, {
        name,
        definedIn: args.defined_in === undefined ? undefined : textArg(args, 'defined_in', true),
      });
      place(document, id, args);
      return { document, said: `Changed "${typeIn(document, id).name}".`, label: 'Change Entity Type' };
    },
  ),
  fn(
    'remove_entity_type',
    'Removes an entity type with the relations it is in.',
    { entity_type: TYPE },
    ['entity_type'],
    (before, args) => {
      const document = copyOf(before);
      const id = findType(document, textArg(args, 'entity_type'));
      const { name } = typeIn(document, id);
      removeElements(document, [typeElement(id)]);
      return { document, said: `Removed "${name}".`, label: 'Remove Entity Type' };
    },
  ),
  fn(
    'add_attribute',
    'Adds an attribute to an entity type, after the ones it has.',
    { entity_type: TYPE, name: ATTRIBUTE_NAME, type: DATA_TYPE, required: REQUIRED },
    ['entity_type', 'name', 'type'],
    (before, args) => {
      const document = copyOf(before);
      const id = findType(document, textArg(args, 'entity_type'));
      own(document, id);
      const name = textArg(args, 'name');
      free(attributeNames(document, id), name, 'an attribute');
      addAttribute(document, id, { name, type: textArg(args, 'type'), required: args.required === true });
      return { document, said: `"${typeIn(document, id).name}" has "${name}".`, label: 'Add Attribute' };
    },
  ),
  fn(
    'set_attribute',
    'Changes an attribute of an entity type. What is left out stays as it is.',
    { entity_type: TYPE, attribute: ATTRIBUTE, name: ATTRIBUTE_NAME, type: DATA_TYPE, required: REQUIRED },
    ['entity_type', 'attribute'],
    (before, args) => {
      const document = copyOf(before);
      const id = findType(document, textArg(args, 'entity_type'));
      own(document, id);
      const at = findAttribute(document, id, textArg(args, 'attribute'));
      const names = attributeNames(document, id);
      const name = textArg(args, 'name', true);
      if (name) {
        free(names, name, 'an attribute', names[at]);
      }
      setAttribute(document, id, at, { name, ...ofAttribute(args) });
      return { document, said: `Changed "${attributeNames(document, id)[at]}".`, label: 'Change Attribute' };
    },
  ),
  fn(
    'remove_attribute',
    'Removes an attribute of an entity type.',
    { entity_type: TYPE, attribute: ATTRIBUTE },
    ['entity_type', 'attribute'],
    (before, args) => {
      const document = copyOf(before);
      const id = findType(document, textArg(args, 'entity_type'));
      own(document, id);
      const at = findAttribute(document, id, textArg(args, 'attribute'));
      const name = attributeNames(document, id)[at];
      removeElements(document, [attributeElement(id, at)]);
      return { document, said: `Removed "${name}".`, label: 'Remove Attribute' };
    },
  ),
  fn(
    'add_relation',
    'Relates one entity type to another, or to itself.',
    { from: TYPE, to: TYPE, label: LABEL },
    ['from', 'to', 'label'],
    (before, args) => {
      const document = copyOf(before);
      const [from, to] = [findType(document, textArg(args, 'from')), findType(document, textArg(args, 'to'))];
      const at = relate(document, from, to, textArg(args, 'label'));
      if (at === undefined) {
        throw new Error('That relation is there already.');
      }
      return { document, said: `${said(document, at)}.`, label: 'Add Relation' };
    },
  ),
  fn(
    'set_relation',
    'Calls a relation between two entity types something else, or leads it the other way.',
    {
      from: TYPE,
      to: TYPE,
      label: { type: 'string', description: 'What it is called now, where there are more between the two.' },
      new_label: LABEL,
      turned: { type: 'boolean', description: 'Whether it leads the other way from now on.' },
    },
    ['from', 'to'],
    (before, args) => {
      const document = copyOf(before);
      const was = findRelation(document, args);
      const [from, to, label] = nth(document.relations, was);
      const ends: [string, string] = args.turned === true ? [to, from] : [from, to];
      const at = relate(document, ...ends, textArg(args, 'new_label', true) || label, was);
      if (at === undefined) {
        throw new Error('That relation is there already.');
      }
      return { document, said: `${said(document, at)}.`, label: 'Change Relation' };
    },
  ),
  fn(
    'remove_relation',
    'Removes a relation between two entity types.',
    { from: TYPE, to: TYPE, label: LABEL },
    ['from', 'to'],
    (before, args) => {
      const document = copyOf(before);
      const at = findRelation(document, args);
      const gone = said(document, at);
      removeElements(document, [relationElement(at)]);
      return { document, said: `Removed: ${gone}.`, label: 'Remove Relation' };
    },
  ),
];

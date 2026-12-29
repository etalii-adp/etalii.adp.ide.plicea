/* Changing what elements share: types, parameters, properties and materials. */
import type { AgentFunction } from '../../../../../../core/platform/service/agent';
import { agentFunction as fn, textArg } from '../../../../../../core/platform/service/agent-kit';
import { KIND_NAMES } from '../../format/schema/kinds';
import { changed, ID, IDS, idsArg, kindArg, lookArg, measured, NAME, VALUE } from './arguments';

/** The functions of the agent for that. */
export const sharing: ReadonlyArray<AgentFunction<string>> = [
  fn(
    'add_type',
    'Add a type of elements, whose measures all elements of the type have.',
    { kind: { type: 'string', enum: KIND_NAMES, description: 'What it is a type of.' }, name: NAME },
    ['kind', 'name'],
    (text, args) => changed(text, 'Add a type', edit => edit.addType(kindArg(args), textArg(args, 'name'))),
  ),
  fn(
    'assign_type',
    'Say of which type elements are.',
    { elements: IDS, type: { type: 'string', description: 'The id of the type; of no type where it is left out.' } },
    ['elements'],
    (text, args) =>
      changed(text, 'Assign a type', edit => {
        edit.assignType(idsArg(args), textArg(args, 'type', true) || undefined);
      }),
  ),
  fn(
    'set_type_measure',
    'Set a measure that all elements of a type have, where the element has no value of its own for it.',
    {
      type: { type: 'string', description: 'The id of the type.' },
      measure: { type: 'string', description: 'The name of the measure, as Thickness.' },
      ...VALUE,
    },
    ['type', 'measure'],
    (text, args) =>
      changed(text, 'Set a measure of a type', edit => {
        edit.setTypeMeasure(textArg(args, 'type'), textArg(args, 'measure'), measured(args));
      }),
  ),
  fn(
    'remove_type_measure',
    'Take a measure off a type. Its elements keep the value they have, each as its own.',
    {
      type: { type: 'string', description: 'The id of the type.' },
      measure: { type: 'string', description: 'The name of the measure.' },
    },
    ['type', 'measure'],
    (text, args) =>
      changed(text, 'Take a measure off a type', edit => {
        edit.setTypeMeasure(textArg(args, 'type'), textArg(args, 'measure'), undefined);
      }),
  ),
  fn(
    'set_parameter',
    'Add a parameter of the project, or change it. Every measure and every other parameter whose formula names it follows.',
    {
      parameter: {
        type: 'string',
        description: 'Its name: letters, digits and _, starting with a letter, as WallHeight.',
      },
      value: { type: 'number', description: 'Its value, a length in metres. Give this or a formula.' },
      formula: VALUE.formula,
      plain_number: { type: 'boolean', description: 'True where it is a number and no length, as a count of steps.' },
    },
    ['parameter'],
    (text, args) =>
      changed(text, 'Set a parameter', edit => {
        const to = measured(args);
        edit.setParameter(textArg(args, 'parameter'), {
          ...(typeof to === 'number' ? { value: to } : { formula: to }),
          ...(typeof args.plain_number === 'boolean' ? { length: !args.plain_number } : {}),
        });
      }),
  ),
  fn(
    'rename_parameter',
    'Give a parameter another name, in every formula too.',
    {
      parameter: { type: 'string', description: 'The name it has.' },
      name: { type: 'string', description: 'The name it gets.' },
    },
    ['parameter', 'name'],
    (text, args) =>
      changed(text, 'Rename a parameter', edit => {
        edit.renameParameter(textArg(args, 'parameter'), textArg(args, 'name'));
      }),
  ),
  fn(
    'remove_parameter',
    'Remove a parameter that no formula uses.',
    { parameter: { type: 'string', description: 'Its name.' } },
    ['parameter'],
    (text, args) =>
      changed(text, 'Remove a parameter', edit => {
        edit.removeParameter(textArg(args, 'parameter'));
      }),
  ),
  fn(
    'set_property',
    'Set a property of an element, a storey or a type in one of its property sets, which is made where it is not there. Give one of text, number and yes.',
    {
      element: ID,
      set: { type: 'string', description: 'The property set, as Pset_WallCommon.' },
      property: { type: 'string', description: 'The property, as FireRating.' },
      text: { type: 'string', description: 'Its value where it is a text.' },
      number: { type: 'number', description: 'Its value where it is a number.' },
      yes: { type: 'boolean', description: 'Its value where it is true or false.' },
    },
    ['element', 'set', 'property'],
    (text, args) =>
      changed(text, 'Set a property', edit => {
        const values = [args.text, args.number, args.yes].filter(
          (one): one is string | number | boolean =>
            typeof one === 'string' || typeof one === 'number' || typeof one === 'boolean',
        );
        const [value] = values;
        if (value === undefined || values.length > 1) {
          throw new Error('Give one of text, number and yes.');
        }
        edit.setProperty(textArg(args, 'element'), textArg(args, 'set'), textArg(args, 'property'), value);
      }),
  ),
  fn(
    'remove_property',
    'Remove a property of an element, a storey or a type.',
    {
      element: ID,
      set: { type: 'string', description: 'The property set it is in.' },
      property: { type: 'string', description: 'The property.' },
    },
    ['element', 'set', 'property'],
    (text, args) =>
      changed(text, 'Remove a property', edit => {
        edit.removeProperty(textArg(args, 'element'), textArg(args, 'set'), textArg(args, 'property'));
      }),
  ),
  fn(
    'add_material',
    'Add a material.',
    {
      name: NAME,
      colour: { type: 'string', description: 'Its colour as #rrggbb.' },
      transparency: { type: 'number', minimum: 0, maximum: 1, description: 'From 0, solid, to 1, not to be seen.' },
    },
    ['name'],
    (text, args) => changed(text, 'Add a material', edit => edit.addMaterial(textArg(args, 'name'), lookArg(args))),
  ),
  fn(
    'assign_material',
    'Say what elements, or all elements of a type, are made of.',
    {
      elements: { ...IDS, description: 'The ids of the elements or types.' },
      material: { type: 'string', description: 'The id of the material; nothing is said where it is left out.' },
    },
    ['elements'],
    (text, args) =>
      changed(text, 'Assign a material', edit => {
        edit.assignMaterial(idsArg(args), textArg(args, 'material', true) || undefined);
      }),
  ),
  fn(
    'remove_material_or_type',
    'Remove a material or a type. The elements that had it stay.',
    { material_or_type: { type: 'string', description: 'The id of the material or the type.' } },
    ['material_or_type'],
    (text, args) =>
      changed(text, 'Remove a material or a type', edit => {
        const id = textArg(args, 'material_or_type');
        if (edit.entity(id).type === 'IfcMaterial') {
          edit.removeMaterial(id);
        } else {
          edit.removeType(id);
        }
      }),
  ),
];

/* What the BIM Model offers the agent a person set (src/core/platform/service/agent.ts): the building in words, each
   part with the id the functions take, and the functions that change it as the plan, the Toolbox, the Properties and
   the menus of the page do, through the same edits (../../model/edits.ts). Each change answers what it made and what is
   wrong in the model afterwards. */
import type {
  AgentDone,
  AgentForm,
  AgentFunction,
  AgentParameter,
} from '../../../../../../core/platform/service/agent';
import {
  agentFunction as fn,
  numberArg,
  textArg,
  textsArg,
  withMeta,
} from '../../../../../../core/platform/service/agent-kit';
import { edited, KIND_NAMES, type Edit, type KindName, type NewElement } from '../../model/edits';
import { elementIn } from '../../model/elements';
import { modelOf } from '../../model/file';
import { findingsOf } from '../../model/findings';
import type { Look } from '../../model/shapes';
import type { Vec2 } from '../../model/vectors';
import { colourRead, metres, modelSaid, nameOf, propertiesSaid, typeWords } from '../../model/words';
import { metas } from './meta';

type Args = Readonly<Record<string, unknown>>;

const POINT = {
  type: 'object',
  properties: { x: { type: 'number' }, y: { type: 'number' } },
  required: ['x', 'y'],
} as const;
const ID: AgentParameter = { type: 'string', description: 'The id of the element, as the model lists it.' };
const IDS: AgentParameter = {
  type: 'array',
  items: { type: 'string' },
  minItems: 1,
  description: 'The ids of the elements.',
};
const NAME: AgentParameter = { type: 'string', description: 'What it is called.' };
const NEW = {
  name: NAME,
  storey: { type: 'string', description: 'The id of its storey; the lowest where it is left out.' },
  type: { type: 'string', description: 'The id of the type it is of. The measures of the type are its measures.' },
} as const satisfies Readonly<Record<string, AgentParameter>>;
const length = (description: string): AgentParameter => ({ type: 'number', description: `${description}, in metres.` });
const VALUE = {
  value: { type: 'number', description: 'The measure as a number, in metres. Give this or a formula.' },
  formula: {
    type: 'string',
    description:
      'The measure as a formula over the parameters, as WallHeight - 0.4: with + - * / ^, brackets, min, max, round, floor, ceil, abs, sqrt, and StoreyHeight for the height of its storey.',
  },
} as const satisfies Readonly<Record<string, AgentParameter>>;

function pointOf(value: unknown, name: string): Vec2 {
  const { x, y } = (value ?? {}) as { x?: unknown; y?: unknown };
  if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) {
    throw new Error(`${name} is a place: an x and a y in metres.`);
  }
  return [x, y];
}
function cornersArg(args: Args): Vec2[] {
  const { corners } = args;
  if (!Array.isArray(corners)) {
    throw new Error('corners is a list of places.');
  }
  return corners.map(one => pointOf(one, 'Each corner'));
}
const needed = (args: Args, name: string): number => {
  const value = numberArg(args, name);
  if (value === undefined) {
    throw new Error(`${name} is a number.`);
  }
  return value;
};
function idsArg(args: Args): string[] {
  const ids = textsArg(args, 'ids');
  if (!ids.length) {
    throw new Error('ids names one element at least.');
  }
  return ids;
}
function kindArg(args: Args): KindName {
  const said = textArg(args, 'kind');
  const kind = KIND_NAMES.find(one => one === said);
  if (!kind) {
    throw new Error(`kind is one of ${KIND_NAMES.join(', ')}.`);
  }
  return kind;
}
function lookArg(args: Args): Look | undefined {
  const said = textArg(args, 'colour', true);
  if (!said) {
    return undefined;
  }
  const look = colourRead(said, numberArg(args, 'transparency') ?? 0);
  if (!look) {
    throw new Error('colour is written as #rrggbb.');
  }
  return look;
}
/* a measure as a person gives it: a number, or a formula after = */
function measured(args: Args): number | string {
  const formula = textArg(args, 'formula', true);
  const value = numberArg(args, 'value');
  if (!formula === (value === undefined)) {
    throw new Error('Give a value or a formula, and not both.');
  }
  return formula ? `=${formula.replace(/^=/, '')}` : (value ?? 0);
}
/* what a new element is given, the measures among the arguments by the names the model has for them */
function given(args: Args, measures: Readonly<Record<string, string>> = {}): NewElement {
  const dims: Record<string, number> = {};
  for (const [name, measure] of Object.entries(measures)) {
    const value = numberArg(args, name);
    if (value !== undefined) {
      dims[measure] = value;
    }
  }
  const { measures: more } = args;
  for (const one of Array.isArray(more) ? (more as unknown[]) : []) {
    const { measure, value } = (one ?? {}) as { measure?: unknown; value?: unknown };
    if (typeof measure !== 'string' || typeof value !== 'number') {
      throw new Error('Each of measures is a measure and its value.');
    }
    dims[measure] = value;
  }
  const [name, storey, of] = ['name', 'storey', 'type'].map(one => textArg(args, one, true));
  return { dims, ...(name ? { name } : {}), ...(storey ? { storey } : {}), ...(of ? { of } : {}) };
}

const MOST_WRONG = 8;
/* runs a change, and answers what it made and what is wrong in the model since */
function changed(text: string, label: string, does: (edit: Edit) => unknown): AgentDone<string> {
  const { text: document, made } = edited(text, does);
  const model = modelOf(document);
  const ids = typeof made === 'string' ? [made] : Array.isArray(made) ? made.map(one => String(one)) : [];
  const before = new Set(findingsOf(text).map(one => one.message));
  const wrong = findingsOf(document).filter(one => !before.has(one.message));
  const said = ids.length
    ? `Made ${ids.map(id => `${id} (${nameOf(model, model.get(id))})`).join(', ')}.`
    : document === text
      ? 'Nothing had to change.'
      : 'Done.';
  return {
    said: [
      said,
      ...(wrong.length ? ['This is wrong in the model since:'] : []),
      ...wrong.slice(0, MOST_WRONG).map(one => `- ${one.message}`),
    ].join('\n'),
    document,
    label,
  };
}

const functions: ReadonlyArray<AgentFunction<string>> = [
  fn(
    'read_element',
    'Read an element, a storey or a type with its property sets.',
    { id: ID },
    ['id'],
    (text, args) => {
      const model = modelOf(text);
      const entity = model.get(textArg(args, 'id'));
      if (!entity) {
        throw new Error(`Nothing in the model has the id ${textArg(args, 'id')}.`);
      }
      const element = elementIn(model, entity.id);
      const dims = Object.entries(element?.dims ?? {}).map(([name, value]) => `${name} ${metres(value)}`);
      return {
        said: [
          `${entity.id} ${typeWords(entity.type)} (${entity.type}) "${model.words(entity, 'Name')}"${dims.length ? `: ${dims.join(', ')}` : ''}`,
          ...(element?.sets.length ? [`Measures that can be set: ${element.sets.join(', ')}`] : []),
          propertiesSaid(model, entity),
        ].join('\n'),
      };
    },
  ),
  fn(
    'add_wall',
    'Add a wall along a line, from its start to its end. The line is the middle of its thickness.',
    {
      start: { ...POINT, description: 'Where it starts, in metres.' },
      end: { ...POINT, description: 'Where it ends, in metres.' },
      ...NEW,
      thickness: length('How thick it is; 0.2 where it is left out'),
      height: length('How high it is; 3 where it is left out'),
      base: length('How far above its storey it stands; 0 where it is left out'),
    },
    ['start', 'end'],
    (text, args) =>
      changed(text, 'Add a wall', edit =>
        edit.addWall(
          pointOf(args.start, 'start'),
          pointOf(args.end, 'end'),
          given(args, { thickness: 'Thickness', height: 'Height', base: 'Base' }),
        ),
      ),
  ),
  fn(
    'add_opening',
    'Add a door or a window to a wall. It stays in the wall when the wall moves.',
    {
      kind: { type: 'string', enum: ['door', 'window'], description: 'What is added.' },
      wall: { type: 'string', description: 'The id of the wall.' },
      along: length('How far its middle is from the start of the wall'),
      name: NAME,
      type: NEW.type,
      width: length('How wide it is; 0.9 for a door and 1.2 for a window where it is left out'),
      height: length('How high it is; 2.1 for a door and 1.2 for a window where it is left out'),
      sill: length('How far its lower edge is above the foot of the wall; 0 for a door and 0.9 for a window'),
    },
    ['kind', 'wall', 'along'],
    (text, args) => {
      const kind = textArg(args, 'kind') === 'door' ? 'door' : 'window';
      return changed(text, `Add a ${kind}`, edit =>
        edit.addFilling(
          kind,
          textArg(args, 'wall'),
          needed(args, 'along'),
          given(args, { width: 'Width', height: 'Height', sill: 'Sill' }),
        ),
      );
    },
  ),
  fn(
    'add_area',
    'Add something with an outline: a slab, a flat roof or a room (space).',
    {
      kind: { type: 'string', enum: ['slab', 'roof', 'space'], description: 'What is added.' },
      corners: { type: 'array', items: POINT, minItems: 3, description: 'Its corners in order, in metres.' },
      ...NEW,
      thickness: length('How thick a slab or a roof is; 0.2 where it is left out'),
      height: length('How high a room is; 2.7 where it is left out'),
      base: length(
        'How far its lower side is above its storey; a slab lies just under the floor where it is left out, a roof and a room on it',
      ),
    },
    ['kind', 'corners'],
    (text, args) => {
      const kind = kindArg(args);
      if (kind !== 'slab' && kind !== 'roof' && kind !== 'space') {
        throw new Error('kind is slab, roof or space.');
      }
      return changed(text, `Add a ${kind}`, edit =>
        edit.addOutline(
          kind,
          cornersArg(args),
          given(args, { thickness: 'Thickness', height: 'Height', base: 'Base' }),
        ),
      );
    },
  ),
  fn(
    'add_object',
    'Add something that stands at a place: a column, furniture, a box, a straight stair or a roof with two slopes. Column, furniture and box are measured by Width, Depth and Height, or Diameter and Height, around their place; a stair by Width, Steps, Riser and Tread, from its first step; a roof by Length, Span, Rise and Thickness, around its place, on top of its storey.',
    {
      kind: { type: 'string', enum: ['column', 'furniture', 'box', 'stair', 'roof'], description: 'What is added.' },
      x: length('Where it stands, along x'),
      y: length('Where it stands, along y'),
      turn: { type: 'number', description: 'How far it is turned against the clock, in degrees.' },
      ...NEW,
      base: length('How far above its storey it stands'),
      measures: {
        type: 'array',
        items: {
          type: 'object',
          properties: { measure: { type: 'string' }, value: { type: 'number' } },
          required: ['measure', 'value'],
        },
        description: 'Its measures by their names, in metres, where they differ from the usual ones.',
      },
    },
    ['kind', 'x', 'y'],
    (text, args) => {
      const kind = kindArg(args);
      if (kind !== 'column' && kind !== 'furniture' && kind !== 'box' && kind !== 'stair' && kind !== 'roof') {
        throw new Error('kind is column, furniture, box, stair or roof.');
      }
      return changed(text, `Add a ${kind}`, edit =>
        edit.addAt(
          kind,
          [needed(args, 'x'), needed(args, 'y')],
          numberArg(args, 'turn') ?? 0,
          given(args, { base: 'Base' }),
        ),
      );
    },
  ),
  fn(
    'add_beam',
    'Add a beam along a line.',
    {
      start: { ...POINT, description: 'Where it starts, in metres.' },
      end: { ...POINT, description: 'Where it ends, in metres.' },
      ...NEW,
      width: length('How wide it is; 0.2 where it is left out'),
      depth: length('How high its section is; 0.3 where it is left out'),
      level: length('How far its middle is above its storey; 2.85 where it is left out'),
    },
    ['start', 'end'],
    (text, args) =>
      changed(text, 'Add a beam', edit =>
        edit.addBeam(
          pointOf(args.start, 'start'),
          pointOf(args.end, 'end'),
          given(args, { width: 'Width', depth: 'Depth', level: 'Level' }),
        ),
      ),
  ),
  fn(
    'set_measure',
    'Set a measure of an element, by the name the model has for it, as Height, Thickness, Width, Sill, Offset or Base: to a value, or to a formula it follows from then on.',
    { id: ID, measure: { type: 'string', description: 'The name of the measure.' }, ...VALUE },
    ['id', 'measure'],
    (text, args) =>
      changed(text, 'Set a measure', edit => {
        edit.setMeasure(textArg(args, 'id'), textArg(args, 'measure'), measured(args));
      }),
  ),
  fn(
    'move_elements',
    'Move elements by a distance. A door or a window moves along its wall, and a wall takes its doors and windows with it.',
    { ids: IDS, dx: length('How far along x'), dy: length('How far along y'), dz: length('How far up') },
    ['ids', 'dx', 'dy'],
    (text, args) =>
      changed(text, 'Move elements', edit => {
        edit.move(idsArg(args), needed(args, 'dx'), needed(args, 'dy'), numberArg(args, 'dz') ?? 0);
      }),
  ),
  fn(
    'turn_element',
    'Turn an element to an angle, against the clock from the x axis; a wall around its start, others around their place.',
    { id: ID, degrees: { type: 'number', description: 'The angle, in degrees.' } },
    ['id', 'degrees'],
    (text, args) =>
      changed(text, 'Turn an element', edit => {
        edit.turnTo(textArg(args, 'id'), needed(args, 'degrees'));
      }),
  ),
  fn(
    'set_line',
    'Set where a wall or a beam starts and where it ends.',
    {
      id: ID,
      start: { ...POINT, description: 'Where it starts, in metres.' },
      end: { ...POINT, description: 'Where it ends, in metres.' },
    },
    ['id', 'start', 'end'],
    (text, args) =>
      changed(text, 'Set a line', edit => {
        edit.setLine(textArg(args, 'id'), pointOf(args.start, 'start'), pointOf(args.end, 'end'));
      }),
  ),
  fn(
    'set_corners',
    'Set the corners of a slab, a flat roof or a room.',
    {
      id: ID,
      corners: { type: 'array', items: POINT, minItems: 3, description: 'Its corners in order, in metres.' },
    },
    ['id', 'corners'],
    (text, args) =>
      changed(text, 'Set the corners', edit => {
        edit.setOutline(textArg(args, 'id'), cornersArg(args));
      }),
  ),
  fn(
    'copy_elements',
    'Copy elements to a distance further, on the same or another storey; a wall with its doors and windows.',
    { ids: IDS, dx: length('How far along x'), dy: length('How far along y'), storey: NEW.storey },
    ['ids', 'dx', 'dy'],
    (text, args) =>
      changed(text, 'Copy elements', edit => {
        const storey = textArg(args, 'storey', true);
        return edit.copy(idsArg(args), needed(args, 'dx'), needed(args, 'dy'), storey || undefined);
      }),
  ),
  fn(
    'remove_elements',
    'Remove elements, a wall with its doors and windows, or storeys with everything on them.',
    { ids: IDS },
    ['ids'],
    (text, args) =>
      changed(text, 'Remove elements', edit => {
        const ids = idsArg(args);
        for (const id of ids) {
          if (!edit.model.is(edit.entity(id), 'IfcBuildingStorey')) {
            edit.element(id);
          }
        }
        edit.remove(ids);
      }),
  ),
  fn(
    'rename',
    'Give an element, a storey, a type or a material another name.',
    { id: ID, name: NAME },
    ['id', 'name'],
    (text, args) =>
      changed(text, 'Rename', edit => {
        const id = textArg(args, 'id');
        if (!edit.model.is(edit.entity(id), 'IfcObjectDefinition') && edit.entity(id).type !== 'IfcMaterial') {
          throw new Error(`${id} is no element, storey, type or material.`);
        }
        edit.rename(id, textArg(args, 'name'));
      }),
  ),
  fn(
    'set_colour',
    'Set the colour of a material, or of one element over the one of its material.',
    {
      id: { type: 'string', description: 'The id of the element or the material.' },
      colour: {
        type: 'string',
        description: 'The colour as #rrggbb. Left out, an element has the colour of its material again.',
      },
      transparency: { type: 'number', minimum: 0, maximum: 1, description: 'From 0, solid, to 1, not to be seen.' },
    },
    ['id'],
    (text, args) =>
      changed(text, 'Set a colour', edit => {
        const id = textArg(args, 'id');
        const look = lookArg(args);
        if (edit.entity(id).type !== 'IfcMaterial') {
          edit.colour(id, look);
        } else if (look) {
          edit.colourMaterial(id, look);
        } else {
          throw new Error('A material is given a colour, as #rrggbb.');
        }
      }),
  ),
  fn(
    'add_storey',
    'Add a storey to the building.',
    { name: NAME, elevation: length('How high its floor lies') },
    ['name', 'elevation'],
    (text, args) =>
      changed(text, 'Add a storey', edit => edit.addStorey(textArg(args, 'name'), needed(args, 'elevation'))),
  ),
  fn(
    'set_elevation',
    'Set how high the floor of a storey lies. Everything on it goes with it.',
    {
      id: { type: 'string', description: 'The id of the storey.' },
      value: { type: 'number', description: 'How high its floor lies, in metres. Give this or a formula.' },
      formula: {
        type: 'string',
        description: 'How high it lies as a formula over the parameters, as 2 * FloorHeight, which it follows then.',
      },
    },
    ['id'],
    (text, args) =>
      changed(text, 'Set an elevation', edit => {
        edit.setElevation(textArg(args, 'id'), measured(args));
      }),
  ),
  fn(
    'move_to_storey',
    'Put elements on another storey, as high above its floor as they were above their own.',
    { ids: IDS, storey: { type: 'string', description: 'The id of the storey.' } },
    ['ids', 'storey'],
    (text, args) =>
      changed(text, 'Move to a storey', edit => {
        edit.toStorey(idsArg(args), textArg(args, 'storey'));
      }),
  ),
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
    { ids: IDS, type: { type: 'string', description: 'The id of the type; of no type where it is left out.' } },
    ['ids'],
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
      name: { type: 'string', description: 'Its name: letters, digits and _, starting with a letter, as WallHeight.' },
      value: { type: 'number', description: 'Its value, a length in metres. Give this or a formula.' },
      formula: VALUE.formula,
      plain_number: { type: 'boolean', description: 'True where it is a number and no length, as a count of steps.' },
    },
    ['name'],
    (text, args) =>
      changed(text, 'Set a parameter', edit => {
        const to = measured(args);
        edit.setParameter(textArg(args, 'name'), {
          ...(typeof to === 'number' ? { value: to } : { formula: to }),
          ...(typeof args.plain_number === 'boolean' ? { length: !args.plain_number } : {}),
        });
      }),
  ),
  fn(
    'rename_parameter',
    'Give a parameter another name, in every formula too.',
    {
      name: { type: 'string', description: 'The name it has.' },
      to: { type: 'string', description: 'The name it gets.' },
    },
    ['name', 'to'],
    (text, args) =>
      changed(text, 'Rename a parameter', edit => {
        edit.renameParameter(textArg(args, 'name'), textArg(args, 'to'));
      }),
  ),
  fn(
    'remove_parameter',
    'Remove a parameter that no formula uses.',
    { name: { type: 'string', description: 'Its name.' } },
    ['name'],
    (text, args) =>
      changed(text, 'Remove a parameter', edit => {
        edit.removeParameter(textArg(args, 'name'));
      }),
  ),
  fn(
    'set_property',
    'Set a property of an element, a storey or a type in one of its property sets, which is made where it is not there. Give one of text, number and yes.',
    {
      id: ID,
      set: { type: 'string', description: 'The property set, as Pset_WallCommon.' },
      name: { type: 'string', description: 'The property, as FireRating.' },
      text: { type: 'string', description: 'Its value where it is a text.' },
      number: { type: 'number', description: 'Its value where it is a number.' },
      yes: { type: 'boolean', description: 'Its value where it is true or false.' },
    },
    ['id', 'set', 'name'],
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
        edit.setProperty(textArg(args, 'id'), textArg(args, 'set'), textArg(args, 'name'), value);
      }),
  ),
  fn(
    'remove_property',
    'Remove a property of an element, a storey or a type.',
    {
      id: ID,
      set: { type: 'string', description: 'The property set it is in.' },
      name: { type: 'string', description: 'The property.' },
    },
    ['id', 'set', 'name'],
    (text, args) =>
      changed(text, 'Remove a property', edit => {
        edit.removeProperty(textArg(args, 'id'), textArg(args, 'set'), textArg(args, 'name'));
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
      ids: { ...IDS, description: 'The ids of the elements or types.' },
      material: { type: 'string', description: 'The id of the material; nothing is said where it is left out.' },
    },
    ['ids'],
    (text, args) =>
      changed(text, 'Assign a material', edit => {
        edit.assignMaterial(idsArg(args), textArg(args, 'material', true) || undefined);
      }),
  ),
  fn(
    'remove_material_or_type',
    'Remove a material or a type. The elements that had it stay.',
    { id: { type: 'string', description: 'The id of the material or the type.' } },
    ['id'],
    (text, args) =>
      changed(text, 'Remove a material or a type', edit => {
        const id = textArg(args, 'id');
        if (edit.entity(id).type === 'IfcMaterial') {
          edit.removeMaterial(id);
        } else {
          edit.removeType(id);
        }
      }),
  ),
];

/** What the tool offers the agent: the model in words, and what it can change of it. */
export const agent: AgentForm<string> = {
  name: 'bim_model',
  about:
    'A building information model in an IFC file: walls with doors and windows, slabs, roofs, columns, beams, stairs, rooms and furniture on storeys, with types, materials and property sets. It is parametric: a measure of an element or a type is a number, or a formula over the parameters of the project, and follows them. Lengths are metres, angles degrees against the clock, x to the right and y up on the plan. Make parameters and types first where measures repeat, then storeys, walls, their doors and windows, and the rest.',
  read: text => text,
  write: text => text,
  describe: text => modelSaid(modelOf(text)),
  functions: withMeta(functions, metas),
};

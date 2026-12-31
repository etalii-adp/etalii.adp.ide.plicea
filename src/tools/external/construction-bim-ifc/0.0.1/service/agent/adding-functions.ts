/* Adding what a building is made of, and reading it. */
import type { AgentFunction } from '../../../../../../core/platform/service/agent';
import { agentFunction as fn, numberArg, textArg } from '../../../../../../core/platform/service/agent-kit';
import { elementIn } from '../../format/elements';
import { modelOf } from '../../format/file';
import { metres, propertiesSaid, typeWords } from '../../format/words';
import { changed, cornersArg, given, ID, inMeters, kindArg, NAME, needed, NEW, POINT, pointArg } from './arguments';

/** The functions of the agent for that. */
export const adding: ReadonlyArray<AgentFunction<string>> = [
  fn(
    'read_element',
    'Read an element, a storey or a type with its property sets.',
    { element: ID },
    ['element'],
    (text, args) => {
      const model = modelOf(text);
      const entity = model.get(textArg(args, 'element'));
      if (!entity) {
        throw new Error(`Nothing in the model has the id ${textArg(args, 'element')}.`);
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
      start: { ...POINT, description: 'Where it starts, in meters.' },
      end: { ...POINT, description: 'Where it ends, in meters.' },
      ...NEW,
      thickness: inMeters('How thick it is; 0.2 where it is left out'),
      height: inMeters('How high it is; 3 where it is left out'),
      base: inMeters('How far above its storey it stands; 0 where it is left out'),
    },
    ['start', 'end'],
    (text, args) =>
      changed(text, 'Add a wall', edit =>
        edit.addWall(
          pointArg(args.start, 'start'),
          pointArg(args.end, 'end'),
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
      along: inMeters('How far its middle is from the start of the wall'),
      name: NAME,
      type: NEW.type,
      width: inMeters('How wide it is; 0.9 for a door and 1.2 for a window where it is left out'),
      height: inMeters('How high it is; 2.1 for a door and 1.2 for a window where it is left out'),
      sill: inMeters('How far its lower edge is above the foot of the wall; 0 for a door and 0.9 for a window'),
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
      corners: { type: 'array', items: POINT, minItems: 3, description: 'Its corners in order, in meters.' },
      ...NEW,
      thickness: inMeters('How thick a slab or a roof is; 0.2 where it is left out'),
      height: inMeters('How high a room is; 2.7 where it is left out'),
      base: inMeters(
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
      x: inMeters('Where it stands, along x'),
      y: inMeters('Where it stands, along y'),
      turn: { type: 'number', description: 'How far it is turned against the clock, in degrees.' },
      ...NEW,
      base: inMeters('How far above its storey it stands'),
      measures: {
        type: 'array',
        items: {
          type: 'object',
          properties: { measure: { type: 'string' }, value: { type: 'number' } },
          required: ['measure', 'value'],
        },
        description: 'Its measures by their names, in meters, where they differ from the usual ones.',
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
      start: { ...POINT, description: 'Where it starts, in meters.' },
      end: { ...POINT, description: 'Where it ends, in meters.' },
      ...NEW,
      width: inMeters('How wide it is; 0.2 where it is left out'),
      depth: inMeters('How high its section is; 0.3 where it is left out'),
      level: inMeters('How far its middle is above its storey; 2.85 where it is left out'),
    },
    ['start', 'end'],
    (text, args) =>
      changed(text, 'Add a beam', edit =>
        edit.addBeam(
          pointArg(args.start, 'start'),
          pointArg(args.end, 'end'),
          given(args, { width: 'Width', depth: 'Depth', level: 'Level' }),
        ),
      ),
  ),
  fn(
    'add_storey',
    'Add a storey to the building.',
    { name: NAME, elevation: inMeters('How high its floor lies') },
    ['name', 'elevation'],
    (text, args) =>
      changed(text, 'Add a storey', edit => edit.addStorey(textArg(args, 'name'), needed(args, 'elevation'))),
  ),
];

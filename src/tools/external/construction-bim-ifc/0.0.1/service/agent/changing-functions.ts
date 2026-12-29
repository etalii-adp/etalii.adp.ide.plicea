/* Changing the measures and the places of elements, their names and colours, and removing them. */
import type { AgentFunction } from '../../../../../../core/platform/service/agent';
import { agentFunction as fn, numberArg, textArg } from '../../../../../../core/platform/service/agent-kit';
import {
  changed,
  cornersArg,
  ID,
  IDS,
  idsArg,
  inMetres,
  lookArg,
  measured,
  NAME,
  needed,
  NEW,
  POINT,
  pointArg,
  VALUE,
} from './arguments';

/** The functions of the agent for that. */
export const changing: ReadonlyArray<AgentFunction<string>> = [
  fn(
    'set_measure',
    'Set a measure of an element, by the name the model has for it, as Height, Thickness, Width, Sill, Offset or Base: to a value, or to a formula it follows from then on.',
    { element: ID, measure: { type: 'string', description: 'The name of the measure.' }, ...VALUE },
    ['element', 'measure'],
    (text, args) =>
      changed(text, 'Set a measure', edit => {
        edit.setMeasure(textArg(args, 'element'), textArg(args, 'measure'), measured(args));
      }),
  ),
  fn(
    'move_elements',
    'Move elements by a distance. A door or a window moves along its wall, and a wall takes its doors and windows with it.',
    { elements: IDS, dx: inMetres('How far along x'), dy: inMetres('How far along y'), dz: inMetres('How far up') },
    ['elements', 'dx', 'dy'],
    (text, args) =>
      changed(text, 'Move elements', edit => {
        edit.move(idsArg(args), needed(args, 'dx'), needed(args, 'dy'), numberArg(args, 'dz') ?? 0);
      }),
  ),
  fn(
    'turn_element',
    'Turn an element to an angle, against the clock from the x axis; a wall around its start, others around their place.',
    { element: ID, degrees: { type: 'number', description: 'The angle, in degrees.' } },
    ['element', 'degrees'],
    (text, args) =>
      changed(text, 'Turn an element', edit => {
        edit.turnTo(textArg(args, 'element'), needed(args, 'degrees'));
      }),
  ),
  fn(
    'set_line',
    'Set where a wall or a beam starts and where it ends.',
    {
      element: ID,
      start: { ...POINT, description: 'Where it starts, in metres.' },
      end: { ...POINT, description: 'Where it ends, in metres.' },
    },
    ['element', 'start', 'end'],
    (text, args) =>
      changed(text, 'Set a line', edit => {
        edit.setLine(textArg(args, 'element'), pointArg(args.start, 'start'), pointArg(args.end, 'end'));
      }),
  ),
  fn(
    'set_corners',
    'Set the corners of a slab, a flat roof or a room.',
    {
      element: ID,
      corners: { type: 'array', items: POINT, minItems: 3, description: 'Its corners in order, in metres.' },
    },
    ['element', 'corners'],
    (text, args) =>
      changed(text, 'Set the corners', edit => {
        edit.setOutline(textArg(args, 'element'), cornersArg(args));
      }),
  ),
  fn(
    'copy_elements',
    'Copy elements to a distance further, on the same or another storey; a wall with its doors and windows.',
    { elements: IDS, dx: inMetres('How far along x'), dy: inMetres('How far along y'), storey: NEW.storey },
    ['elements', 'dx', 'dy'],
    (text, args) =>
      changed(text, 'Copy elements', edit => {
        const storey = textArg(args, 'storey', true);
        return edit.copy(idsArg(args), needed(args, 'dx'), needed(args, 'dy'), storey || undefined);
      }),
  ),
  fn(
    'remove_elements',
    'Remove elements, a wall with its doors and windows, or storeys with everything on them.',
    { elements: IDS },
    ['elements'],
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
    'rename_element',
    'Give an element, a storey, a type or a material another name.',
    { element: ID, name: NAME },
    ['element', 'name'],
    (text, args) =>
      changed(text, 'Rename', edit => {
        const id = textArg(args, 'element');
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
      element: { type: 'string', description: 'The id of the element or the material.' },
      colour: {
        type: 'string',
        description: 'The colour as #rrggbb. Left out, an element has the colour of its material again.',
      },
      transparency: { type: 'number', minimum: 0, maximum: 1, description: 'From 0, solid, to 1, not to be seen.' },
    },
    ['element'],
    (text, args) =>
      changed(text, 'Set a colour', edit => {
        const id = textArg(args, 'element');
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
    'set_elevation',
    'Set how high the floor of a storey lies. Everything on it goes with it.',
    {
      storey: { type: 'string', description: 'The id of the storey.' },
      value: { type: 'number', description: 'How high its floor lies, in metres. Give this or a formula.' },
      formula: {
        type: 'string',
        description: 'How high it lies as a formula over the parameters, as 2 * FloorHeight, which it follows then.',
      },
    },
    ['storey'],
    (text, args) =>
      changed(text, 'Set an elevation', edit => {
        edit.setElevation(textArg(args, 'storey'), measured(args));
      }),
  ),
  fn(
    'move_to_storey',
    'Put elements on another storey, as high above its floor as they were above their own.',
    { elements: IDS, storey: { type: 'string', description: 'The id of the storey.' } },
    ['elements', 'storey'],
    (text, args) =>
      changed(text, 'Move to a storey', edit => {
        edit.toStorey(idsArg(args), textArg(args, 'storey'));
      }),
  ),
];

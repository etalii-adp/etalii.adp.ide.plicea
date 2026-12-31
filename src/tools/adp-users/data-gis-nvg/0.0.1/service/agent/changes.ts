/* The functions with which the agent moves and reshapes what NATO Vector Graphics data holds, as a person does on its map
   and in the Properties (format/edit.ts). */
import type { AgentFunction } from '../../../../../../core/platform/service/agent';
import { agentFunction as fn, numberArg, textArg } from '../../../../../../core/platform/service/agent-kit';
import { present } from '../../../../../../core/platform/present';
import { degree, metres, readable, withAttribute, withMoved, withPlaceAt, withPlaces } from '../../format/edit';
import { allOf } from '../../format/read-nvg';
import type { Measure, NvgElement, NvgKind } from '../../format/read';
import { elementAt, KEY, PLACE, placeArg, type Doc } from './parts';

/* the measures each shape has that is given by a center or a line, in meters, the angles of ANGLES in degrees */
const MEASURED: Readonly<Partial<Record<NvgKind, readonly Measure[]>>> = {
  circle: ['r'],
  ellipse: ['rx', 'ry', 'rotation'],
  rect: ['rx', 'ry', 'rotation'],
  arcband: ['minr', 'maxr', 'startangle', 'endangle'],
  corridor: ['width'],
};
const ANGLES: readonly Measure[] = ['rotation', 'startangle', 'endangle'];
/* the fewest places the shapes that go through places have */
const FEWEST: Readonly<Partial<Record<NvgKind, number>>> = { polyline: 2, polygon: 3, multipoint: 1, corridor: 2 };

const shapesOf = (element: NvgElement): readonly NvgElement[] =>
  element.children?.length ? allOf(element.children).filter(one => one.places.length) : [element];

/** The functions that move and reshape an element. */
export const changeFunctions: ReadonlyArray<AgentFunction<Doc>> = [
  fn(
    'move_element',
    'Moves an element as a whole, so that its first place (its point, its center or the first place of its line) comes at a place; the rest of it goes along. A group is moved with everything in it.',
    { element: KEY, to: { ...PLACE, description: 'Where its first place goes: longitude and latitude in degrees.' } },
    ['element', 'to'],
    (before, args) => {
      const element = elementAt(readable(before), textArg(args, 'element'));
      const [x, y] = placeArg(args.to, 'to');
      const shapes = shapesOf(element);
      const from = shapes[0]?.places[0];
      if (!from) {
        throw new Error(`${element.key} has no place to move from.`);
      }
      const [east, north] = [x - from[0], y - from[1]];
      for (const [px, py] of shapes.flatMap(one => one.places)) {
        if (Math.abs(px + east) > 180 || Math.abs(py + north) > 90) {
          throw new Error(`${element.key} would go beyond the edge of the map there.`);
        }
      }
      return {
        document: shapes.reduce((text, one) => withMoved(text, one.key, east, north), before),
        said: `Moved ${element.key} to ${x},${y}.`,
        label: 'Move element',
      };
    },
  ),
  fn(
    'set_places',
    'Gives a line, an area, a corridor or several points (multipoint) other places in the place of those it has, or moves one of them.',
    {
      element: KEY,
      places: {
        type: 'array',
        items: PLACE,
        minItems: 1,
        description:
          'All its places, in order: a line or a corridor has at least 2, an area at least 3. With at, the one place.',
      },
      at: { type: 'integer', minimum: 1, description: 'To move one place alone: which one, the first being 1.' },
    },
    ['element', 'places'],
    (before, args) => {
      const element = elementAt(readable(before), textArg(args, 'element'));
      const fewest = FEWEST[element.type];
      if (!fewest) {
        throw new Error(`A ${element.type} goes through no places: move it with move_element.`);
      }
      const given = (args.places as unknown[]).map((place, at) => placeArg(place, `places[${at}]`));
      const at = numberArg(args, 'at', true);
      if (at !== undefined && (given.length !== 1 || at > element.places.length)) {
        throw new Error(`With at, give one place, and at is from 1 to ${element.places.length}.`);
      }
      const places =
        at === undefined
          ? given
          : element.places.map((one, index) => (index === at - 1 ? present(given[0], 'place') : one));
      if (places.length < fewest) {
        throw new Error(`A ${element.type} has at least ${fewest} places.`);
      }
      const document =
        element.type === 'multipoint' && at !== undefined
          ? withPlaceAt(before, element.key, at, present(given[0], 'place'))
          : element.type === 'corridor'
            ? withAttribute(before, element.key, 'points', places.map(place => place.map(degree).join(',')).join(' '))
            : withPlaces(before, element.key, places);
      return { document, said: `${element.key} goes through ${places.length} places now.`, label: 'Reshape element' };
    },
  ),
  fn(
    'set_measures',
    'Changes the measures of a circle (r), an ellipse or a rect (rx, ry, rotation), an arcband (minr, maxr, startangle, endangle) or a corridor (width). What is left out stays.',
    {
      element: KEY,
      r: { type: 'number', description: 'The radius, in meters.' },
      rx: { type: 'number', description: 'Half the width (east), in meters.' },
      ry: { type: 'number', description: 'Half the height (north), in meters.' },
      rotation: {
        type: 'number',
        minimum: 0,
        maximum: 360,
        description: 'How far it is turned, in degrees clockwise.',
      },
      minr: { type: 'number', minimum: 0, description: 'The inner range, in meters.' },
      maxr: { type: 'number', description: 'The outer range, in meters.' },
      startangle: { type: 'number', minimum: 0, maximum: 360, description: 'Where it starts, in degrees from north.' },
      endangle: { type: 'number', minimum: 0, maximum: 360, description: 'Where it ends, in degrees from north.' },
      width: { type: 'number', description: 'The width, in meters.' },
    },
    ['element'],
    (before, args) => {
      const element = elementAt(readable(before), textArg(args, 'element'));
      const has = MEASURED[element.type] ?? [];
      const given = Object.keys(args).filter(name => !['element', 'item'].includes(name)) as Measure[];
      const stray = given.find(name => !has.includes(name));
      if (stray || !given.length) {
        throw new Error(`A ${element.type} has the measures: ${has.join(', ') || 'none'}.`);
      }
      let document = before;
      for (const name of given) {
        const value = present(numberArg(args, name), name);
        if (value <= 0 && name !== 'minr' && !ANGLES.includes(name)) {
          throw new Error(`${name} of a ${element.type} is a number of meters more than 0.`);
        }
        document = withAttribute(document, element.key, name, metres(value));
      }
      return {
        document,
        said: `${element.key} has ${given.map(name => `${name} ${String(args[name])}`).join(', ')} now.`,
        label: 'Resize element',
      };
    },
  ),
];

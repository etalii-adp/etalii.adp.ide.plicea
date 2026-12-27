/* The functions with which the agent works on the objects of Scribbles as a person does with the pens, the handles and the
   menu of its canvas: it draws a stroke, resizes, turns, copies and orders objects, and puts an end of a line elsewhere.
   They are the operations the canvas carries out (client/operations.ts). */
import type { AgentFunction } from '../../../../../../core/platform/service/agent';
import { agentFunction as fn, numberArg, textArg, textsArg } from '../../../../../../core/platform/service/agent-kit';
import { present } from '../../../../../../core/platform/present';
import { DASHES, PENS, type ScribblesDocument, type ScribblesEnd, type ScribblesObject } from '../../document';
import { objectLines, objectsOf } from '../../disk/disk';
import { anchorsOf } from '../../client/geometry';
import { frameOf } from '../../client/geometry/touched';
import { addStroke, type Look } from '../../client/operations/shapes';
import { backward, duplicate, forward, toBack, toFront } from '../../client/operations';
import { scale, turn } from '../../client/operations/move-and-erase';
import { setEnd } from '../../client/operations/looks-and-lines';
import { changed, objectOf, OBJECTS, type Args, type Doc } from './parts';

/* where objects go in the order, by the word of the menu */
const ORDERS: Readonly<Record<string, (doc: ScribblesDocument, ids: readonly string[]) => ScribblesDocument>> = {
  front: toFront,
  back: toBack,
  forward,
  backward,
};
const objectsIn = (before: Doc, args: Args): ScribblesObject[] =>
  textsArg(args, 'objects').map(id => objectOf(before.drawing, id));
const frame = (objects: readonly ScribblesObject[]) => present(frameOf(objects), 'the frame of the objects');

/* a size that is more than nothing */
const sizeArg = (args: Args, name: string): number | undefined => {
  const size = numberArg(args, name);
  if (size !== undefined && size <= 0) {
    throw new Error(`${name} is more than 0.`);
  }
  return size;
};

/** The functions that draw with a pen and change the objects of a drawing. */
export const changeFunctions: ReadonlyArray<AgentFunction<Doc>> = [
  fn(
    'draw_stroke',
    'Draws a line by hand with a pen, through places one after another; many places close together make a smooth line. A highlighter draws under everything, the others over it.',
    {
      places: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            x: { type: 'number', description: 'Across; right is more.' },
            y: { type: 'number', description: 'Down; down is more.' },
          },
          required: ['x', 'y'],
        },
        minItems: 1,
        maxItems: 2000,
        description: 'The places the pen goes through; one place is a dot.',
      },
      pen: { type: 'string', enum: PENS, description: 'What it is drawn with; a pen where none.' },
      colour: {
        type: 'string',
        description: 'A colour of the palette, or a value as #1f6feb; ink where none.',
      },
      size: { type: 'number', minimum: 0.5, maximum: 64, description: 'How thick it is, 0.5 to 64; 2 where none.' },
      dash: { type: 'string', enum: DASHES, description: 'How it is drawn.' },
    },
    ['places'],
    (before, args) => {
      const places = args.places as ReadonlyArray<{ x: number; y: number }>;
      const colour = textArg(args, 'colour', true);
      const size = numberArg(args, 'size');
      const drawing = addStroke(before.drawing, {
        points: places.flatMap(({ x, y }) => [x, y]),
        ...(args.pen ? { pen: textArg(args, 'pen') as Look['pen'] } : {}),
        ...(colour ? { colour } : {}),
        ...(size === undefined ? {} : { size }),
        ...(args.dash ? { dash: textArg(args, 'dash') as Look['dash'] } : {}),
      });
      const stroke = drawing.objects.at(-1);
      if (drawing === before.drawing || !stroke) {
        throw new Error('That stroke cannot be drawn.');
      }
      return changed(before, drawing, `Drew the stroke ${stroke.id}.`, 'Draw stroke');
    },
  ),
  fn(
    'resize_objects',
    'Makes the frame around objects another size, its top left corner staying where it is; several objects are scaled together, and their places with them. Where one of width and height is left out, the proportions stay. A label is as large as its letters: give those a text_size with set_look.',
    {
      objects: OBJECTS,
      width: { type: 'number', description: 'How wide the frame around them is from then on.' },
      height: { type: 'number', description: 'How high the frame around them is from then on.' },
    },
    ['objects'],
    (before, args) => {
      const objects = objectsIn(before, args);
      if (objects.length === 1 && objects[0]?.type === 'text' && objects[0].form !== 'memo') {
        throw new Error('A label is as large as its letters: give it a text_size with set_look.');
      }
      const box = frame(objects);
      const [width, height] = [sizeArg(args, 'width'), sizeArg(args, 'height')];
      if (width === undefined && height === undefined) {
        throw new Error('Give a width, a height or both.');
      }
      if ((width !== undefined && !box.width) || (height !== undefined && !box.height)) {
        throw new Error('What has no width or no height keeps having none.');
      }
      const across = width === undefined ? present(height, 'height') / box.height : width / box.width;
      const down = height === undefined ? across : height / box.height;
      /* the corner of a frame that is turned is where it was turned to */
      const [halfWide, halfHigh] = [box.width / 2, box.height / 2];
      const angle = (box.rotation * Math.PI) / 180;
      const about: [number, number] = [
        box.x + halfWide - halfWide * Math.cos(angle) + halfHigh * Math.sin(angle),
        box.y + halfHigh - halfWide * Math.sin(angle) - halfHigh * Math.cos(angle),
      ];
      const ids = objects.map(one => one.id);
      return changed(
        before,
        scale(before.drawing, ids, { across, down, about, turn: box.rotation }),
        `Resized ${ids.join(', ')}.`,
        'Resize',
      );
    },
  ),
  fn(
    'turn_objects',
    'Turns objects about the middle of the frame around them, clockwise; several turn together. Turning by a negative number goes back.',
    {
      objects: OBJECTS,
      degrees: { type: 'number', minimum: -360, maximum: 360, description: 'By how many degrees, clockwise.' },
    },
    ['objects', 'degrees'],
    (before, args) => {
      const objects = objectsIn(before, args);
      const box = frame(objects);
      const ids = objects.map(one => one.id);
      const degrees = present(numberArg(args, 'degrees'), 'degrees');
      return changed(
        before,
        turn(before.drawing, ids, degrees, [box.x + box.width / 2, box.y + box.height / 2]),
        `Turned ${ids.join(', ')} by ${degrees} degrees.`,
        'Turn',
      );
    },
  ),
  fn(
    'order_objects',
    'Puts objects over or under others: to the front, to the back, or one step forward or backward.',
    {
      objects: OBJECTS,
      to: { type: 'string', enum: Object.keys(ORDERS), description: 'Where they go.' },
    },
    ['objects', 'to'],
    (before, args) => {
      const ids = objectsIn(before, args).map(one => one.id);
      const to = textArg(args, 'to');
      const order = present(ORDERS[to], 'the order that is named');
      return changed(before, order(before.drawing, ids), `Put ${ids.join(', ')} ${to}.`, 'Order');
    },
  ),
  fn(
    'duplicate_objects',
    'Copies objects, a step right of and under them; a line between two of them is attached to their copies.',
    { objects: OBJECTS },
    ['objects'],
    (before, args) => {
      const ids = objectsIn(before, args).map(one => one.id);
      const copies = duplicate(before.drawing, ids, { lines: objectLines, objects: objectsOf });
      return changed(before, copies.doc, `Copied them as ${copies.ids.join(', ')}.`, 'Duplicate');
    },
  ),
  fn(
    'set_line_end',
    'Puts one end of a connection line elsewhere: on a side of a shape, which it follows from then on, or loose at a place.',
    {
      line: { type: 'string', description: 'The id of the line.' },
      which: { type: 'string', enum: ['from', 'to'], description: 'Which of its ends.' },
      shape: { type: 'string', description: 'The id of the shape it goes to; with none, x and y say the place.' },
      anchor: {
        type: 'string',
        description: 'The side of the shape, as right or top; another one is refused with those it has.',
      },
      x: { type: 'number', description: 'Where a loose end goes, across.' },
      y: { type: 'number', description: 'Where a loose end goes, down.' },
    },
    ['line', 'which'],
    (before, args) => {
      const line = objectOf(before.drawing, textArg(args, 'line'));
      if (line.type !== 'line') {
        throw new Error(`${line.id} is no line.`);
      }
      const drawing = setEnd(before.drawing, line.id, args.which === 'from' ? 'from' : 'to', endArg(before, args));
      if (drawing === before.drawing) {
        throw new Error('The end is there already, or would come to where the other end is.');
      }
      return changed(before, drawing, `Put the end of ${line.id} there.`, 'Move line end');
    },
  ),
];

/* where an end of a line goes, as the arguments say it */
function endArg(before: Doc, args: Args): ScribblesEnd {
  const named = textArg(args, 'shape', true);
  if (named) {
    const shape = objectOf(before.drawing, named);
    if (shape.type !== 'shape') {
      throw new Error(`${shape.id} is no shape, and a line is attached to shapes alone.`);
    }
    const sides = anchorsOf(shape).map(one => one.id);
    const anchor = textArg(args, 'anchor', true) || present(sides[0], 'a side of the shape');
    if (!sides.includes(anchor)) {
      throw new Error(`${shape.id} has no side "${anchor}". Its sides are: ${sides.join(', ')}.`);
    }
    return { object: shape.id, anchor, x: 0, y: 0 };
  }
  const [x, y] = [numberArg(args, 'x'), numberArg(args, 'y')];
  if (x === undefined || y === undefined) {
    throw new Error('Name the shape the end goes to, or give its x and y.');
  }
  return { x, y };
}

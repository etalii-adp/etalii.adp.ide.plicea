/* What Scribbles offers the agent a person set (src/core/platform/service/agent.ts; an experiment): the drawing in words, its
   shapes, texts, connection lines and strokes, each with its id, place and look, and the functions that add shapes,
   texts and lines, change what they say and how they look, move them and take them away. They are the operations
   the tool's own canvas carries out (client/operations.ts), so a drawing the agent makes is one a person could have
   drawn. What draws with a pen, resizes, turns, copies and orders is in changes.ts. Nothing here reads a disk. */
import type { AgentForm, AgentFunction } from '../../../../../../core/platform/service/agent';
import {
  agentFunction as fn,
  numberArg,
  textArg,
  textsArg,
  withMeta,
} from '../../../../../../core/platform/service/agent-kit';
import {
  ALIGNS,
  DASHES,
  FONTS,
  LINE_ENDS,
  NO_FILL,
  PALETTE,
  ROUTES,
  type ScribblesObject,
  type ScribblesShape,
  WEIGHTS,
} from '../../document';
import { readScribbles, writeScribbles } from '../../disk/disk';
import {
  addLabel,
  addLine,
  addMemo,
  addShape,
  move,
  remove,
  setLook,
  setText,
  type Look,
} from '../../client/operations';
import { primitiveOf, primitives, spelled } from '../../client/primitives';
import { changeFunctions } from './changes';
import { meta } from './meta';
import { changed, objectOf, OBJECTS, round, type Args, type Doc } from './parts';
import { present } from '../../../../../../core/platform/present';

const what = (object: ScribblesObject): string =>
  object.type === 'shape'
    ? `${primitiveOf(object.primitive)?.name ?? object.primitive} shape`
    : object.type === 'text'
      ? (object.form ?? 'label')
      : object.type === 'line'
        ? 'line'
        : 'stroke';
const said = (text: string | undefined): string => (text ? `, says ${JSON.stringify(text)}` : '');

/* the drawing in words, the lowest first */
export function describe(doc: Doc): string {
  const objects = [...doc.drawing.objects].sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
  const lines = [`Objects (${objects.length}), from the lowest to the highest; a box is its top left corner and size:`];
  for (const object of objects) {
    const look = [
      'colour' in object && object.colour ? `colour ${object.colour}` : '',
      'fill' in object && object.fill && object.fill !== NO_FILL ? `fill ${object.fill}` : '',
    ]
      .filter(Boolean)
      .join(', ');
    const head = `- ${what(object)} ${object.id}`;
    if (object.type === 'line') {
      const end = (one: typeof object.from): string =>
        one.object ? `${one.object} (${one.anchor})` : `x ${round(one.x)}, y ${round(one.y)}`;
      const arrows = [
        object.begin && object.begin !== 'none' ? `begins with ${object.begin}` : '',
        object.end && object.end !== 'none' ? `ends with ${object.end}` : '',
      ]
        .filter(Boolean)
        .join(', ');
      lines.push(
        `${head}: from ${end(object.from)} to ${end(object.to)}${arrows ? ', ' + arrows : ''}${look ? ', ' + look : ''}${said(object.text)}`,
      );
      continue;
    }
    const box =
      object.width !== undefined && object.height !== undefined
        ? `at x ${round(object.x)}, y ${round(object.y)}, ${round(object.width)} × ${round(object.height)}`
        : `at x ${round(object.x)}, y ${round(object.y)}`;
    const text = object.type === 'stroke' ? '' : said(object.text);
    const turned = object.rotation ? `, turned ${round(object.rotation)}°` : '';
    lines.push(`${head} ${box}${turned}${look ? ', ' + look : ''}${text}`);
  }
  return lines.join('\n');
}

/* The anchor of a shape a line to another place leaves from: the side that faces it. */
function facing(shape: ScribblesShape, toward: { x: number; y: number }): string {
  const [x, y] = [shape.x + shape.width / 2, shape.y + shape.height / 2];
  const [dx, dy] = [(toward.x - x) / shape.width, (toward.y - y) / shape.height];
  return Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? 'right' : 'left') : dy >= 0 ? 'bottom' : 'top';
}
const middleOf = (object: ScribblesObject): { x: number; y: number } =>
  object.type === 'line'
    ? { x: (object.from.x + object.to.x) / 2, y: (object.from.y + object.to.y) / 2 }
    : { x: object.x + (object.width ?? 0) / 2, y: object.y + (object.height ?? 0) / 2 };

/* what a function was told of a look */
function lookOf(args: Args): Look {
  const look: Look = {};
  const word = (name: string): string | undefined => textArg(args, name, true) || undefined;
  const colour = word('colour');
  if (colour) {
    look.colour = colour;
  }
  const fill = word('fill');
  if (fill) {
    look.fill = fill;
  }
  const size = numberArg(args, 'size');
  if (size !== undefined) {
    look.size = size;
  }
  const dash = word('dash');
  if (dash) {
    look.dash = dash as Look['dash'];
  }
  const begin = word('begin');
  if (begin) {
    look.begin = begin as Look['begin'];
  }
  const end = word('end');
  if (end) {
    look.end = end as Look['end'];
  }
  const route = word('route');
  if (route) {
    look.route = route as Look['route'];
  }
  const textSize = numberArg(args, 'text_size');
  if (textSize !== undefined) {
    look.textSize = textSize;
  }
  const font = word('font');
  if (font) {
    look.font = font as Look['font'];
  }
  const weight = word('weight');
  if (weight) {
    look.weight = weight as Look['weight'];
  }
  const align = word('align');
  if (align) {
    look.align = align as Look['align'];
  }
  if (typeof args.italic === 'boolean') {
    look.italic = args.italic;
  }
  const textColour = word('text_colour');
  if (textColour) {
    look.textColour = textColour;
  }
  return look;
}

const COLOUR = {
  type: 'string',
  description: `A colour of the palette (${PALETTE.join(', ')}; ink is the colour of text), or a value as #1f6feb.`,
} as const;
const FILL = {
  type: 'string',
  description: `What it is filled with: a colour as colour takes, or "${NO_FILL}".`,
} as const;
const LOOK = {
  colour: COLOUR,
  fill: FILL,
  size: {
    type: 'number',
    minimum: 0.5,
    maximum: 64,
    description: 'How thick its line is, 0.5 to 64; 2 where none is said.',
  },
  dash: { type: 'string', description: 'How its line is drawn.', enum: DASHES },
  text_size: {
    type: 'number',
    minimum: 4,
    maximum: 256,
    description: 'How large its letters are, 4 to 256; 16 where none is said.',
  },
} as const;
const LETTERS = {
  font: { type: 'string', description: 'The font of its text.', enum: FONTS },
  weight: { type: 'string', description: 'How heavy its letters are.', enum: WEIGHTS },
  italic: { type: 'boolean', description: 'Whether its letters are italic.' },
  align: { type: 'string', description: 'Where the lines of its text stand.', enum: ALIGNS },
  text_colour: { type: 'string', description: 'The colour of the text of a shape or a line, as colour takes it.' },
} as const;
const LINE_LOOK = {
  route: { type: 'string', description: 'How a line goes from end to end.', enum: ROUTES },
  begin: { type: 'string', description: 'What a line begins with.', enum: LINE_ENDS },
  end: { type: 'string', description: 'What a line ends with; an arrow points at its "to".', enum: LINE_ENDS },
} as const;
export const functions: ReadonlyArray<AgentFunction<Doc>> = [
  fn(
    'add_shape',
    'Adds a shape of a primitive, with its middle at a place, over everything else; it can say a text inside it.',
    {
      primitive: {
        type: 'string',
        description: 'What it is: a primitive as group/id.',
        enum: primitives().map(one => spelled(one)),
      },
      x: { type: 'number', description: 'Where its middle goes, across.' },
      y: { type: 'number', description: 'Where its middle goes, down.' },
      width: { type: 'number', description: 'How wide it is; as its primitive is dropped where none.' },
      height: { type: 'number', description: 'How high it is; as its primitive is dropped where none.' },
      text: { type: 'string', description: 'What it says inside.' },
      ...LOOK,
    },
    ['primitive', 'x', 'y'],
    (before, args) => {
      const primitive = textArg(args, 'primitive');
      if (!primitiveOf(primitive)) {
        throw new Error(`There is no primitive ${primitive}.`);
      }
      const [x, y] = [
        present(numberArg(args, 'x'), "numberArg(args, 'x')"),
        present(numberArg(args, 'y'), "numberArg(args, 'y')"),
      ];
      const added = addShape(before.drawing, primitive, [x, y]);
      const id = added.ids[0];
      if (!id) {
        throw new Error('That shape cannot be added there.');
      }
      const shape = added.doc.objects.find(one => one.id === id) as ScribblesShape;
      const [width, height] = [numberArg(args, 'width'), numberArg(args, 'height')];
      if (width !== undefined && width > 0) {
        [shape.x, shape.width] = [round(x - width / 2), round(width)];
      }
      if (height !== undefined && height > 0) {
        [shape.y, shape.height] = [round(y - height / 2), round(height)];
      }
      let drawing = setLook(added.doc, [id], lookOf(args));
      const text = textArg(args, 'text', true);
      if (text) {
        drawing = setText(drawing, id, text);
      }
      const name = present(primitiveOf(primitive), 'primitiveOf(primitive)').name;
      return changed(before, drawing, `Added the ${name} shape ${id}.`, `Add ${name}`);
    },
  ),
  fn(
    'add_text',
    'Adds a text: a label, as large as what it says, with its top left corner at a place, or a memo, wrapped in a box with a background.',
    {
      text: { type: 'string', description: 'What it says; lines are split by \\n.' },
      x: { type: 'number', description: 'Where its top left corner goes, across.' },
      y: { type: 'number', description: 'Where its top left corner goes, down.' },
      memo: { type: 'boolean', description: 'true for a memo in a box; a label where none.' },
      width: { type: 'number', description: 'How wide a memo is; 200 where none.' },
      height: { type: 'number', description: 'How high a memo is; 120 where none.' },
      colour: COLOUR,
      fill: FILL,
      text_size: LOOK.text_size,
    },
    ['text', 'x', 'y'],
    (before, args) => {
      const text = textArg(args, 'text');
      const [x, y] = [
        present(numberArg(args, 'x'), "numberArg(args, 'x')"),
        present(numberArg(args, 'y'), "numberArg(args, 'y')"),
      ];
      const look = lookOf(args);
      const added =
        args.memo === true
          ? addMemo(
              before.drawing,
              { x, y, width: numberArg(args, 'width') || 200, height: numberArg(args, 'height') || 120 },
              text,
              look,
            )
          : addLabel(before.drawing, [x, y], text, look);
      const id = added.ids[0];
      if (!id) {
        throw new Error('That text cannot be added there.');
      }
      const form = args.memo === true ? 'memo' : 'label';
      return changed(before, added.doc, `Added the ${form} ${id}.`, `Add ${form}`);
    },
  ),
  fn(
    'add_line',
    'Draws a connection line from one object to another, attached to the sides that face each other, so it follows them when they move.',
    {
      from: { type: 'string', description: 'The id of the shape it starts at.' },
      to: { type: 'string', description: 'The id of the shape it goes to.' },
      text: { type: 'string', description: 'What it says along it.' },
      ...LINE_LOOK,
      colour: COLOUR,
      size: LOOK.size,
      dash: LOOK.dash,
    },
    ['from', 'to'],
    (before, args) => {
      const [from, to] = [
        objectOf(before.drawing, textArg(args, 'from')),
        objectOf(before.drawing, textArg(args, 'to')),
      ];
      const end = (one: ScribblesObject, other: ScribblesObject) =>
        one.type === 'shape'
          ? { object: one.id, anchor: facing(one, middleOf(other)), x: 0, y: 0 }
          : { ...middleOf(one) };
      const look = lookOf(args);
      const added = addLine(before.drawing, end(from, to), end(to, from), look);
      const id = added.ids[0];
      if (!id) {
        throw new Error('A line goes between two places that are not one.');
      }
      const text = textArg(args, 'text', true);
      const drawing = text ? setText(added.doc, id, text) : added.doc;
      return changed(before, drawing, `Drew the line ${id} from ${from.id} to ${to.id}.`, 'Add line');
    },
  ),
  fn(
    'set_text',
    'Changes what a shape, a line, a label or a memo says; a label or a memo that says nothing is taken away.',
    {
      object: { type: 'string', description: 'The id of the object.' },
      text: { type: 'string', description: 'What it says from now on.' },
    },
    ['object'],
    (before, args) => {
      const object = objectOf(before.drawing, textArg(args, 'object'));
      if (object.type === 'stroke') {
        throw new Error('A stroke says nothing.');
      }
      const text = typeof args.text === 'string' ? args.text : '';
      return changed(
        before,
        setText(before.drawing, object.id, text),
        `${object.id} says ${JSON.stringify(text)}.`,
        'Edit text',
      );
    },
  ),
  fn(
    'set_look',
    'Changes how objects look: only what is given changes, and each takes what of it it has.',
    { objects: OBJECTS, ...LOOK, ...LETTERS, ...LINE_LOOK },
    ['objects'],
    (before, args) => {
      const ids = textsArg(args, 'objects').map(id => objectOf(before.drawing, id).id);
      return changed(
        before,
        setLook(before.drawing, ids, lookOf(args)),
        `Changed the look of ${ids.join(', ')}.`,
        'Change look',
      );
    },
  ),
  fn(
    'move_objects',
    'Moves objects by a distance; lines attached to them follow.',
    {
      objects: OBJECTS,
      dx: { type: 'number', description: 'How far across; right is more.' },
      dy: { type: 'number', description: 'How far down; down is more.' },
    },
    ['objects', 'dx', 'dy'],
    (before, args) => {
      const ids = textsArg(args, 'objects').map(id => objectOf(before.drawing, id).id);
      const drawing = move(
        before.drawing,
        ids,
        present(numberArg(args, 'dx'), "numberArg(args, 'dx')"),
        present(numberArg(args, 'dy'), "numberArg(args, 'dy')"),
      );
      return changed(before, drawing, `Moved ${ids.join(', ')}.`, 'Move');
    },
  ),
  fn(
    'remove_objects',
    'Takes objects away; a line attached to a shape that goes stays, loose where it was.',
    { objects: OBJECTS },
    ['objects'],
    (before, args) => {
      const ids = textsArg(args, 'objects').map(id => objectOf(before.drawing, id).id);
      return changed(before, remove(before.drawing, ids), `Took ${ids.join(', ')} away.`, 'Delete');
    },
  ),
  ...changeFunctions,
];

export const agent: AgentForm<Doc> = {
  name: 'scribbles',
  about:
    'Scribbles is a free drawing: shapes of primitives (group/id, as basic/rectangle or flowchart/decision), labels and memos, connection lines between shapes, and strokes a pen drew (draw_stroke). Places are in points, x to the right and y down; a shape of a basic primitive is about 120 × 80. Read a drawing before you change it, and keep 40 or more between shapes so lines between them read well.',
  read: source => {
    const read = readScribbles(source);
    if ('error' in read) {
      throw new Error(read.error);
    }
    return read;
  },
  write: doc => writeScribbles(doc.identity, doc.drawing),
  describe,
  functions: withMeta(functions, meta),
};

/* What an image offers the agent a person set (src/core/platform/service/agent.ts): which picture file it shows, what is
   done to it and what is drawn on it, and the functions that turn, mirror, crop and adjust the picture and draw on it,
   change it and take it away. The agent is told the format and the size of the picture, which it does not see. The
   picture file is read beside the document and never changed; saving the image as a file is the person's to do, since
   the page draws it. */
import type { AgentContext, AgentFiles, AgentForm, AgentFunction } from '../../../../../../core/platform/service/agent';
import {
  agentFunction,
  copyOf,
  importEach,
  MOST_IMPORTED,
  numberArg,
  refusedSaid,
  textArg,
  textsArg,
  withMeta,
} from '../../../../../../core/platform/service/agent-kit';
import { FORMAT_LABELS, imageInfo, type ImageInfo } from '../../../../../libraries/library-image/0.0.1/public';
import {
  addMark,
  arrowBetween,
  changeMark,
  COLOUR_NAMES,
  COLOURS,
  colourNamed,
  crop,
  EFFECT_LABELS,
  isColour,
  LINE_HEIGHT,
  lettersFor,
  lineFor,
  MARK_LABELS,
  mirror,
  penThrough,
  removeMarks,
  turnedSize,
  turnQuarter,
  type ColourName,
  type Size,
} from '../../client/operations';
import { EFFECTS, MARK_KINDS, untouched, type Effect, type ImageDocument, type Mark } from '../../document';
import { isImageDocument } from '../collaborate/objects';
import { meta } from './meta';

type Doc = ImageDocument;
type Args = Readonly<Record<string, unknown>>;

/* what the picture file a document names is, read before a function runs */
async function readFor(path: string, files: AgentFiles): Promise<ImageInfo> {
  if (!path) {
    throw new Error('The image shows no picture file yet: set one with set_image.');
  }
  const info = imageInfo(await files.bytes(path));
  if (!info) {
    throw new Error(`"${path}" is no PNG, JPEG, BMP or GIF picture.`);
  }
  return info;
}
const infoOf = (context: AgentContext | undefined): ImageInfo => context?.prepared as ImageInfo;
/* a function that needs the size of the picture */
const sized = (
  name: string,
  description: string,
  properties: Parameters<typeof agentFunction>[2],
  required: readonly string[],
  run: AgentFunction<Doc>['run'],
): AgentFunction<Doc> => ({
  ...agentFunction<Doc>(name, description, properties, required, run),
  prepares: (doc, _args, files) => readFor(doc.image, files),
});

const saidSize = ({ width, height }: Size): string => `${width} by ${height} pixels`;
const saidMark = (mark: Mark): string =>
  `${MARK_LABELS[mark.kind].toLowerCase()} (id ${mark.id}), ${colourNamed(mark.colour)}, ${mark.kind === 'arrow' ? `${mark.width} long` : `${mark.width} by ${mark.height}`} around ${mark.x}, ${mark.y}${mark.angle ? `, turned ${mark.angle}°` : ''}${mark.text === undefined ? '' : `: ${JSON.stringify(mark.text)}`}`;

export function describe(doc: Doc): string {
  if (!doc.image) {
    return 'It shows no picture file yet: set one with set_image.';
  }
  const { brightness, contrast, saturation } = doc.adjust;
  return [
    `It shows the picture file "${doc.image}". Its format and size are answered by read_image.`,
    `Turned ${doc.turn}° with the clock${doc.mirrored ? ' and then mirrored left for right' : ''}; ${doc.crop ? `cropped to ${saidSize(doc.crop)} from ${doc.crop.x}, ${doc.crop.y}` : 'not cropped'}.`,
    `Brightness ${brightness}, contrast ${contrast}, saturation ${saturation}; effect: ${doc.effect}.`,
    '',
    `Drawn on it (${doc.marks.length}), from the back to the front:`,
    ...(doc.marks.length ? doc.marks.map(mark => `- ${saidMark(mark)}`) : ['- nothing yet']),
  ].join('\n');
}

const COLOUR = {
  type: 'string',
  description: `One of ${COLOUR_NAMES.join(', ')}, or a colour as #rrggbb; red where not given.`,
} as const;
function colourArg(args: Args): string | undefined {
  const named = textArg(args, 'colour', true).toLowerCase();
  if (!named) {
    return undefined;
  }
  const colour = (COLOUR_NAMES as readonly string[]).includes(named) ? COLOURS[named as ColourName] : named;
  if (!isColour(colour)) {
    throw new Error(`"${named}" is no colour: give one of ${COLOUR_NAMES.join(', ')}, or one as #rrggbb`);
  }
  return colour;
}
const need = (args: Args, name: string, what: string): number => {
  const value = numberArg(args, name);
  if (value === undefined) {
    throw new Error(`${what} needs ${name}`);
  }
  return value;
};
/* as much as a thing drawn may be large, so that a wrong number makes no picture that cannot be drawn */
const LARGEST = 100_000;
const place = { type: 'number', minimum: -LARGEST, maximum: LARGEST } as const;
const length = { type: 'number', minimum: 1, maximum: LARGEST } as const;

/* how much room a text takes that is not broken: near enough for its middle, which the page draws it around */
const textHeight = (text: string, size: number): number => text.split('\n').length * size * LINE_HEIGHT;
const textWidth = (text: string, size: number): number =>
  Math.max(...text.split('\n').map(line => line.length)) * size * 0.6 + size;

/* something to draw, from what the agent gave of it */
function drawnOf(entry: Args, size: Size): Omit<Mark, 'id'> {
  const kind = MARK_KINDS.find(one => one === entry.kind);
  if (!kind) {
    throw new Error(`kind is one of ${MARK_KINDS.join(', ')}`);
  }
  const what = `a drawing of kind ${kind}`;
  const colour = colourArg(entry) ?? COLOURS.red;
  const line = numberArg(entry, 'line') ?? lineFor(size);
  if (kind === 'pen') {
    const points = entry.points;
    if (!Array.isArray(points) || points.length < 2) {
      throw new Error(`${what} needs points, two at least`);
    }
    return { kind, colour, line, ...penThrough(points as Array<{ x: number; y: number }>) };
  }
  const [x, y] = [need(entry, 'x', what), need(entry, 'y', what)];
  if (kind === 'arrow') {
    const to = { x: need(entry, 'to_x', what), y: need(entry, 'to_y', what) };
    if (to.x === x && to.y === y) {
      throw new Error('an arrow ends elsewhere than it starts');
    }
    return { kind, colour, line, ...arrowBetween({ x, y }, to) };
  }
  if (kind === 'text') {
    const text = textArg(entry, 'text');
    const letters = numberArg(entry, 'size') ?? lettersFor(size);
    const width = numberArg(entry, 'width') ?? textWidth(text, letters);
    const height = textHeight(text, letters);
    return { kind, colour, x: x + width / 2, y: y + height / 2, width, height, text, size: letters };
  }
  const [width, height] = [need(entry, 'width', what), need(entry, 'height', what)];
  return { kind, colour, line, x: x + width / 2, y: y + height / 2, width, height, filled: entry.filled === true };
}

const markNamed = (doc: Doc, id: string): Mark => {
  const mark = doc.marks.find(one => one.id === id);
  if (!mark) {
    throw new Error(`Nothing drawn on the picture has the id "${id}".`);
  }
  return mark;
};

export const functions: ReadonlyArray<AgentFunction<Doc>> = [
  {
    ...agentFunction<Doc>(
      'set_image',
      'Sets the picture file the image shows: a PNG, JPEG, BMP or GIF file that the project has already. What was done to the picture before it stays.',
      {
        path: {
          type: 'string',
          minLength: 5,
          maxLength: 1024,
          description:
            'The path of the picture file from the folder the image is in, as "Site plan.png", or "../photos/Site.jpg" for one in another folder.',
        },
      },
      ['path'],
      (before, args, context) => {
        const doc = copyOf(before);
        doc.image = textArg(args, 'path').replace(/\\/g, '/');
        const info = infoOf(context);
        return {
          document: doc,
          said: `It shows "${doc.image}", a ${FORMAT_LABELS[info.format]} picture of ${saidSize(info)}.`,
          label: 'Set picture file',
        };
      },
    ),
    prepares: (_doc, args, files) => readFor(textArg(args, 'path').replace(/\\/g, '/'), files),
  },
  sized(
    'read_image',
    'Answers the format of the picture file and how large the picture is as it stands, turned and before it is cropped, which is what every place is given in. What the picture shows cannot be read.',
    {},
    [],
    (doc, _args, context) => {
      const info = infoOf(context);
      const size = turnedSize(info, doc.turn);
      return {
        said: `"${doc.image}" is ${info.moves ? 'an animated' : 'a'} ${FORMAT_LABELS[info.format]} picture. As it is turned now it is ${saidSize(size)}${doc.crop ? `, cropped to ${saidSize(doc.crop)} from ${doc.crop.x}, ${doc.crop.y}` : ''}.`,
      };
    },
  ),
  sized(
    'turn_image',
    'Turns the picture a quarter or a half, or mirrors it, with what is drawn on it and what it is cropped to.',
    {
      how: {
        type: 'string',
        enum: ['right', 'left', 'half', 'mirror', 'mirror_down'],
        description:
          'right and left turn it a quarter with the clock or against it, half turns it upside down, mirror swaps left and right, and mirror_down swaps top and bottom.',
      },
    },
    ['how'],
    (before, args, context) => {
      const doc = copyOf(before);
      const size = turnedSize(infoOf(context), doc.turn);
      const how = textArg(args, 'how');
      if (how === 'mirror' || how === 'mirror_down') {
        mirror(doc, size, how === 'mirror_down');
      } else {
        turnQuarter(doc, size, how !== 'left');
        if (how === 'half') {
          turnQuarter(doc, turnedSize(infoOf(context), doc.turn), true);
        }
      }
      return {
        document: doc,
        said: `The picture is ${saidSize(turnedSize(infoOf(context), doc.turn))} now.`,
        label: how.startsWith('mirror') ? 'Mirror image' : 'Turn image',
      };
    },
  ),
  sized(
    'crop_image',
    'Crops the picture to a box, in pixels from the top left of the whole picture as it is turned; called with nothing it takes the crop away. What is cropped off is not lost.',
    {
      x: { ...place, description: 'The left of the box.' },
      y: { ...place, description: 'The top of the box.' },
      width: { ...length, description: 'How wide the box is.' },
      height: { ...length, description: 'How high the box is.' },
    },
    [],
    (before, args, context) => {
      const doc = copyOf(before);
      const size = turnedSize(infoOf(context), doc.turn);
      const given = ['x', 'y', 'width', 'height'].filter(name => numberArg(args, name) !== undefined);
      if (!given.length) {
        crop(doc, size);
        return { document: doc, said: `It shows the whole picture, ${saidSize(size)}.`, label: 'Remove crop' };
      }
      const box = {
        x: need(args, 'x', 'A crop'),
        y: need(args, 'y', 'A crop'),
        width: need(args, 'width', 'A crop'),
        height: need(args, 'height', 'A crop'),
      };
      if (!crop(doc, size, box)) {
        throw new Error(`Nothing of the picture is in that box: it is ${saidSize(size)}.`);
      }
      return {
        document: doc,
        said: doc.crop
          ? `It is cropped to ${saidSize(doc.crop)} from ${doc.crop.x}, ${doc.crop.y}.`
          : 'That is the whole picture, so it is not cropped.',
        label: 'Crop image',
      };
    },
  ),
  agentFunction<Doc>(
    'adjust_image',
    'Sets the brightness, the contrast, the saturation and the effect of the picture; what is not given stays as it is.',
    {
      brightness: { type: 'integer', minimum: -100, maximum: 100, description: 'From -100 (dark) to 100; 0 is as is.' },
      contrast: { type: 'integer', minimum: -100, maximum: 100, description: 'From -100 (flat) to 100; 0 is as is.' },
      saturation: {
        type: 'integer',
        minimum: -100,
        maximum: 100,
        description: 'From -100 (no colour) to 100; 0 is as is.',
      },
      effect: { type: 'string', enum: EFFECTS, description: 'What is done to its colours as a whole.' },
    },
    [],
    (before, args) => {
      const doc = copyOf(before);
      const names = ['brightness', 'contrast', 'saturation'] as const;
      for (const name of names) {
        doc.adjust[name] = numberArg(args, name, true) ?? doc.adjust[name];
      }
      doc.effect = (textArg(args, 'effect', true) || doc.effect) as Effect;
      return {
        document: doc,
        said: `${names.map(name => `${name} ${doc.adjust[name]}`).join(', ')}, effect ${EFFECT_LABELS[doc.effect].toLowerCase()}.`,
        label: 'Adjust image',
      };
    },
  ),
  sized(
    'draw_on_image',
    `Draws rectangles, ellipses, arrows, pen lines and texts on the picture, in front of what is there, as one change. Places are in pixels from the top left of the whole picture as it is turned (read_image says how large it is). One that is wrong is refused alone, with its place in the list. ${MOST_IMPORTED} at most in one call.`,
    {
      drawings: {
        type: 'array',
        minItems: 1,
        maxItems: MOST_IMPORTED,
        description: 'What to draw, from the back to the front.',
        items: {
          type: 'object',
          properties: {
            kind: {
              type: 'string',
              enum: MARK_KINDS,
              description:
                'box is a rectangle and oval an ellipse, both with x, y, width and height; arrow has x, y, to_x and to_y; pen has points; text has x, y and text.',
            },
            x: { ...place, description: 'The left of it, or where an arrow starts.' },
            y: { ...place, description: 'The top of it, or where an arrow starts.' },
            width: {
              ...length,
              description:
                'How wide it is; for a text, where its lines are broken, which is as wide as it is if not given.',
            },
            height: { ...length, description: 'How high a box or an oval is.' },
            to_x: { ...place, description: 'Where an arrow points, across.' },
            to_y: { ...place, description: 'Where an arrow points, down.' },
            points: {
              type: 'array',
              minItems: 2,
              maxItems: 5000,
              description: 'The places a pen line goes through.',
              items: { type: 'object', properties: { x: place, y: place }, required: ['x', 'y'] },
            },
            text: { type: 'string', minLength: 1, maxLength: 5000, description: 'What a text says.' },
            size: { type: 'number', minimum: 4, maximum: 5000, description: 'How high the letters of a text are.' },
            colour: COLOUR,
            line: { type: 'number', minimum: 0.5, maximum: 1000, description: 'How thick its line is.' },
            filled: {
              type: 'boolean',
              description: 'Whether a box or an oval is filled, as to cover what is under it.',
            },
          },
          required: ['kind'],
        },
      },
    },
    ['drawings'],
    (before, args, context) => {
      const doc = copyOf(before);
      const size = turnedSize(infoOf(context), doc.turn);
      const ids: string[] = [];
      const { taken, refused } = importEach(args, 'drawings', entry => {
        ids.push(addMark(doc, drawnOf(entry, size)));
      });
      return {
        document: doc,
        said: [`Drew ${taken}, with the ids ${ids.join(', ')}.`, refusedSaid(refused)].filter(Boolean).join(' '),
        label: taken === 1 ? 'Draw on image' : `Draw ${taken} on image`,
      };
    },
  ),
  agentFunction<Doc>(
    'change_drawing',
    'Changes something that is drawn on the picture; what is not given stays as it is.',
    {
      id: { type: 'string', minLength: 1, maxLength: 60, description: 'Its id, as the document lists it.' },
      x: { ...place, description: 'Its middle, across.' },
      y: { ...place, description: 'Its middle, down.' },
      width: { ...length, description: 'How wide it is, or how long an arrow is.' },
      height: { ...length, description: 'How high a box, an oval or a pen line is.' },
      angle: { type: 'number', minimum: -360, maximum: 360, description: 'How far it is turned with the clock.' },
      colour: { ...COLOUR, description: `One of ${COLOUR_NAMES.join(', ')}, or a colour as #rrggbb.` },
      line: { type: 'number', minimum: 0.5, maximum: 1000, description: 'How thick its line is.' },
      filled: { type: 'boolean', description: 'Whether a box or an oval is filled.' },
      text: { type: 'string', minLength: 1, maxLength: 5000, description: 'What a text says.' },
      size: { type: 'number', minimum: 4, maximum: 5000, description: 'How high the letters of a text are.' },
    },
    ['id'],
    (before, args) => {
      const doc = copyOf(before);
      const mark = markNamed(doc, textArg(args, 'id'));
      const only = (name: string, ...kinds: ReadonlyArray<Mark['kind']>): void => {
        if (args[name] !== undefined && !kinds.includes(mark.kind)) {
          throw new Error(`${MARK_LABELS[mark.kind]} ${mark.id} has no ${name}.`);
        }
      };
      only('text', 'text');
      only('size', 'text');
      only('filled', 'box', 'oval');
      only('line', 'box', 'oval', 'arrow', 'pen');
      only('height', 'box', 'oval', 'pen');
      const to: Partial<Omit<Mark, 'id' | 'kind'>> = {};
      for (const name of ['x', 'y', 'width', 'height', 'angle', 'line', 'size'] as const) {
        const value = numberArg(args, name);
        if (value !== undefined) {
          to[name] = value;
        }
      }
      const colour = colourArg(args);
      if (colour) {
        to.colour = colour;
      }
      if (typeof args.filled === 'boolean') {
        to.filled = args.filled;
      }
      if (mark.kind === 'text') {
        to.text = textArg(args, 'text', true) || (mark.text ?? '');
        to.height = textHeight(to.text, to.size ?? mark.size ?? 12);
      }
      changeMark(doc, mark.id, to);
      return { document: doc, said: `It is now: ${saidMark(markNamed(doc, mark.id))}.`, label: 'Change drawing' };
    },
  ),
  agentFunction<Doc>(
    'remove_drawings',
    'Takes away what is drawn on the picture, by the ids. The picture stays as it is.',
    {
      ids: {
        type: 'array',
        minItems: 1,
        maxItems: MOST_IMPORTED,
        description: 'The ids of what to take away, as the document lists them.',
        items: { type: 'string' },
      },
    },
    ['ids'],
    (before, args) => {
      const doc = copyOf(before);
      const ids = textsArg(args, 'ids').map(id => markNamed(doc, id).id);
      removeMarks(doc, ids);
      return { document: doc, said: `Took ${ids.length} away.`, label: 'Remove drawings' };
    },
  ),
];

export const agent: AgentForm<Doc> = {
  name: 'image',
  about:
    'An image shows a PNG, JPEG, BMP or GIF picture file of the project, and keeps how it is turned, mirrored, cropped and adjusted and what is drawn on it: rectangles, ellipses, arrows, pen lines and texts, each with an id. The picture file itself is never changed. You cannot see the picture: ask the person where something is, or go by the sizes read_image answers. A person saves the image as a new file with Save Image As.',
  read: source => {
    const doc: unknown = source.trim() ? JSON.parse(source) : untouched();
    if (!isImageDocument(doc)) {
      throw new Error(
        'An image names a picture file, says how it is turned and adjusted, and holds what is drawn on it.',
      );
    }
    return doc;
  },
  write: doc => JSON.stringify(doc, null, 2) + '\n',
  describe,
  functions: withMeta(functions, meta),
};

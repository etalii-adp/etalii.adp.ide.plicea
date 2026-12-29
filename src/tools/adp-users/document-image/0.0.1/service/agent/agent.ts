/* What an image offers the agent a person set (src/core/platform/service/agent.ts): its format and size, and the
   functions that turn, mirror, crop and adjust the picture and draw on it. The agent does not see the picture. What it
   does is written into the picture file, in its own format, by code that needs no browser (library-image), so that it
   works wherever the agent runs. A picture that moves is refused, since writing it would leave one picture of it. */
import type { AgentForm, AgentFunction } from '../../../../../../core/platform/service/agent';
import {
  agentFunction,
  importEach,
  MOST_IMPORTED,
  numberArg,
  refusedSaid,
  textArg,
  withMeta,
} from '../../../../../../core/platform/service/agent-kit';
import { base64Of, bytesOf } from '../../../../../../core/platform/texts/base64';
import {
  colourPixels,
  croppedPixels,
  decoded,
  ellipse,
  encoded,
  fill,
  FORMAT_LABELS,
  imageInfo,
  keptOf,
  lettersMissing,
  mirroredPixels,
  stroke,
  textLines,
  textOutlines,
  turnedPixels,
  withKept,
  type ImageInfo,
  type Outline,
  type Pixels,
  type Place,
} from '../../../../../libraries/library-image/0.0.1/public';
import {
  ARROW_HEAD,
  ARROW_SPREAD,
  COLOUR_NAMES,
  COLOURS,
  EFFECT_LABELS,
  isColour,
  LINE_HEIGHT,
  lettersFor,
  lineFor,
  type ColourName,
  type Size,
} from '../../format/operations';
import { EFFECTS, MARK_KINDS, type Effect } from '../../document';
import { earlierImage } from '../../format/earlier';
import { meta } from './meta';

/* a picture file, and what it is; an empty file is nothing yet */
interface Doc {
  readonly bytes: Uint8Array;
  readonly info?: ImageInfo;
}
type Args = Readonly<Record<string, unknown>>;

const saidSize = ({ width, height }: Size): string => `${width} by ${height} pixels`;
/* What the agent is told of the document: the kind and size of its picture, or that it has none. */
export function describe({ info }: Doc): string {
  if (!info) {
    return 'The file is empty: a person puts a picture in it.';
  }
  return `It is ${info.moves ? 'a picture that moves, which is only looked at' : 'a picture'}: a ${FORMAT_LABELS[info.format]} file of ${saidSize(info)}.`;
}

/* what a change makes of the picture: other pixels, or the ones it was given, drawn on */
type Making = (picture: Pixels, args: Args) => { picture: Pixels; said: string; label: string };
/* a function that changes the picture, which is written in the format it had */
const changing = (
  name: string,
  description: string,
  properties: Parameters<typeof agentFunction>[2],
  required: readonly string[],
  make: Making,
): AgentFunction<Doc> =>
  agentFunction<Doc>(name, description, properties, required, ({ bytes, info }, args) => {
    if (!info) {
      throw new Error('The file is empty: a person puts a picture in it first.');
    }
    if (info.moves) {
      throw new Error('This picture moves, and writing it would leave one still picture of it. It is only looked at.');
    }
    let before: Pixels;
    try {
      before = decoded(bytes);
    } catch (error) {
      throw new Error(
        `The picture cannot be changed: ${error instanceof Error ? error.message : 'it cannot be read'}.`,
        { cause: error },
      );
    }
    const { picture, said, label } = make(before, args);
    const after = withKept(encoded(picture, info.format), keptOf(bytes));
    return { document: { bytes: after, ...infoIn(after) }, said, label };
  });
const infoIn = (bytes: Uint8Array): { info?: ImageInfo } => {
  const info = imageInfo(bytes);
  return info ? { info } : {};
};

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

/* the outlines of something to draw, from what the agent gave of it, and its colour */
function drawnOf(entry: Args, size: Size): { outlines: Outline[]; colour: string } {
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
    return {
      colour,
      outlines: stroke(
        (points as Array<{ x: number; y: number }>).map(({ x, y }): Place => [x, y]),
        line,
      ),
    };
  }
  const [x, y] = [need(entry, 'x', what), need(entry, 'y', what)];
  if (kind === 'arrow') {
    const to: Place = [need(entry, 'to_x', what), need(entry, 'to_y', what)];
    const length = Math.hypot(to[0] - x, to[1] - y);
    if (!length) {
      throw new Error('an arrow ends elsewhere than it starts');
    }
    const head = Math.min(line * ARROW_HEAD, length);
    const [across, down] = [(to[0] - x) / length, (to[1] - y) / length];
    const barb = (side: number): Place => [
      to[0] - across * head - down * head * ARROW_SPREAD * side,
      to[1] - down * head + across * head * ARROW_SPREAD * side,
    ];
    return { colour, outlines: [...stroke([[x, y], to], line), ...stroke([barb(1), to, barb(-1)], line)] };
  }
  if (kind === 'text') {
    const text = textArg(entry, 'text');
    const missing = lettersMissing(text);
    if (missing.length) {
      throw new Error(`the text has letters that cannot be drawn: ${missing.join(' ')}`);
    }
    const letters = numberArg(entry, 'size') ?? lettersFor(size);
    return {
      colour,
      outlines: textLines(text, letters, numberArg(entry, 'width')).flatMap((said, at) =>
        textOutlines(said, x, y + at * letters * LINE_HEIGHT, letters),
      ),
    };
  }
  const [width, height] = [need(entry, 'width', what), need(entry, 'height', what)];
  const outline: Outline =
    kind === 'oval'
      ? ellipse(x + width / 2, y + height / 2, width / 2, height / 2)
      : [
          [x, y],
          [x + width, y],
          [x + width, y + height],
          [x, y + height],
        ];
  return { colour, outlines: [...stroke(outline, line, true), ...(entry.filled === true ? [outline] : [])] };
}

const ONCE =
  'It is written into the picture file, which Undo takes back. A JPEG picture loses a little with every change, so ask for all of it at once where you can.';

export const functions: ReadonlyArray<AgentFunction<Doc>> = [
  agentFunction<Doc>(
    'read_image',
    'Answers the format of the picture and how large it is, which is what every place is given in. What the picture shows cannot be read.',
    {},
    [],
    doc => ({ said: describe(doc) }),
  ),
  changing(
    'turn_image',
    `Turns the picture a quarter or a half, or mirrors it. ${ONCE}`,
    {
      how: {
        type: 'string',
        enum: ['right', 'left', 'half', 'mirror', 'mirror_down'],
        description:
          'right and left turn it a quarter with the clock or against it, half turns it upside down, mirror swaps left and right, and mirror_down swaps top and bottom.',
      },
    },
    ['how'],
    (before, args) => {
      const how = textArg(args, 'how');
      const picture = how.startsWith('mirror')
        ? mirroredPixels(before, how === 'mirror_down')
        : turnedPixels(before, how === 'right' ? 90 : how === 'left' ? 270 : 180);
      return {
        picture,
        said: `The picture is ${saidSize(picture)} now.`,
        label: how.startsWith('mirror') ? 'Mirror image' : 'Turn image',
      };
    },
  ),
  changing(
    'crop_image',
    `Crops the picture to a box, in pixels from its top left. What is outside of the box is gone from the file. ${ONCE}`,
    {
      x: { ...place, description: 'The left of the box.' },
      y: { ...place, description: 'The top of the box.' },
      width: { ...length, description: 'How wide the box is.' },
      height: { ...length, description: 'How high the box is.' },
    },
    ['x', 'y', 'width', 'height'],
    (before, args) => {
      const [x, y] = [need(args, 'x', 'A crop'), need(args, 'y', 'A crop')];
      const [left, top] = [Math.max(0, Math.round(x)), Math.max(0, Math.round(y))];
      const right = Math.min(before.width, Math.round(x + need(args, 'width', 'A crop')));
      const bottom = Math.min(before.height, Math.round(y + need(args, 'height', 'A crop')));
      if (right <= left || bottom <= top) {
        throw new Error(`Nothing of the picture is in that box: it is ${saidSize(before)}.`);
      }
      const picture = croppedPixels(before, { x: left, y: top, width: right - left, height: bottom - top });
      return { picture, said: `The picture is ${saidSize(picture)} now.`, label: 'Crop image' };
    },
  ),
  changing(
    'adjust_image',
    `Changes the brightness, the contrast and the saturation of the picture as it is now, and then gives it an effect; what is not given stays as it is. ${ONCE}`,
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
    (picture, args) => {
      const names = ['brightness', 'contrast', 'saturation'] as const;
      const [brightness = 0, contrast = 0, saturation = 0] = names.map(name => numberArg(args, name, true));
      const effect = (textArg(args, 'effect', true) || 'none') as Effect;
      if (!brightness && !contrast && !saturation && effect === 'none') {
        throw new Error('Nothing was asked to be changed.');
      }
      colourPixels(picture, { brightness, contrast, saturation, effect });
      return {
        picture,
        said: `Changed by brightness ${brightness}, contrast ${contrast}, saturation ${saturation}, effect ${EFFECT_LABELS[effect].toLowerCase()}.`,
        label: 'Adjust image',
      };
    },
  ),
  changing(
    'draw_on_image',
    `Draws rectangles, ellipses, arrows, pen lines and texts on the picture, as one change. Places are in pixels from its top left (read_image says how large it is). What is drawn is part of the picture then, and only Undo takes it away. One that is wrong is refused alone, with its place in the list. ${MOST_IMPORTED} at most in one call. ${ONCE}`,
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
    (picture, args) => {
      const { taken, refused } = importEach(args, 'drawings', entry => {
        const { outlines, colour } = drawnOf(entry, picture);
        fill(picture, outlines, colour);
      });
      return {
        picture,
        said: [`Drew ${taken}.`, refusedSaid(refused)].filter(Boolean).join(' '),
        label: taken === 1 ? 'Draw on image' : `Draw ${taken} on image`,
      };
    },
  ),
];

export const agent: AgentForm<Doc> = {
  name: 'image',
  about:
    'An image is a PNG, JPEG, BMP or GIF picture file. What you do to it is written into that file, as in any picture editor. You cannot see the picture: ask the person where something is, or go by the size read_image answers.',
  read: source => {
    const bytes = bytesOf(source.trim());
    const doc = { bytes, ...infoIn(bytes) };
    if (bytes.length && !doc.info) {
      throw new Error(
        earlierImage(bytes)
          ? 'This image was made with an earlier version of its tool: a person makes a picture file of it on its page.'
          : 'This file is no PNG, JPEG, BMP or GIF picture, whatever its name says.',
      );
    }
    return doc;
  },
  write: ({ bytes }) => base64Of(bytes),
  describe,
  functions: withMeta(functions, meta),
};

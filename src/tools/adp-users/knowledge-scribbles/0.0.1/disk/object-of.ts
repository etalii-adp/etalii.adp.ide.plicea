/* Reads an object of Scribbles, with what is wrong with it. */
import { type Node, isScalar } from 'yaml';
import {
  fail,
  flag,
  list as listed,
  number,
  once,
  pairsOf,
  text,
} from '../../../../ide/ide-settings/0.0.1/disk/public';
import {
  ALIGNS,
  COLOUR_VALUE,
  DASHES,
  DEFAULTS,
  FONTS,
  LINE_ENDS,
  NO_FILL,
  OBJECT_TYPES,
  PALETTE,
  PENS,
  ROUTES,
  SIZE_RANGE,
  TEXT_FORMS,
  TEXT_SIZE_RANGE,
  WEIGHTS,
  WIDTH_RANGE,
} from './values';
import { EVERY, ID, KEYS, type Keys, WORDS } from './shape-keys';
import type {
  ScribblesEnd,
  ScribblesLine,
  ScribblesObject,
  ScribblesShape,
  ScribblesStroke,
  ScribblesText,
  ScribblesWords,
} from '../document';
import { nth, present } from '../../../../../core/platform/present';

/* a tenth is as fine as a place, a size and a point are kept */
export const tenth = (value: number): number => {
  const rounded = Math.round(value * 10) / 10;
  return rounded === 0 ? 0 : rounded;
};
/* how far a point may lie outside its box and still be a rounding of a point on it */
const SLACK = 0.05;

const oneOf = <T extends string>(node: Node | null | undefined, what: string, known: readonly T[]): T => {
  const value = text(node, what);
  return (known as readonly string[]).includes(value)
    ? (value as T)
    : fail(`${what} is "${value}", and is one of ${known.join(', ')}.`);
};
const within = (node: Node | null | undefined, what: string, [least, most]: readonly [number, number]): number => {
  const value = number(node, what);
  return value >= least && value <= most
    ? value
    : fail(`${what} is ${value}, and is at least ${least} and at most ${most}.`);
};
const colourOf = (node: Node | null | undefined, what: string, orNone = false): string => {
  const value = text(node, what);
  return (PALETTE as readonly string[]).includes(value) || COLOUR_VALUE.test(value) || (orNone && value === NO_FILL)
    ? value
    : fail(
        `${what} is "${value}", and is one of ${PALETTE.join(', ')}${orNone ? `, ${NO_FILL}` : ''} or a value as "#rrggbb" in lower case.`,
      );
};
/* a stream: the numbers of a list, as the YAML reader gives them or as the text between its brackets */
const streamOf = (found: Keys, streams: Record<string, string> | undefined, key: string, what: string): number[] => {
  const of = `${what}, ${key}`;
  const numbers =
    streams && Object.hasOwn(streams, key)
      ? present(streams[key], 'streams[key]')
          .split(',')
          .map(part => part.trim())
          .filter((part, _index, all) => part !== '' || all.length > 1)
          .map(part => (A_NUMBER.test(part) ? Number(part) : fail(`${of} is not a list of numbers.`)))
      : listed(found.get(key), of).map(item =>
          isScalar(item) && typeof item.value === 'number' && Number.isFinite(item.value)
            ? item.value
            : fail(`${of} is not a list of numbers.`),
        );
  return numbers.map(tenth);
};
const A_NUMBER = /^-?\d+(\.\d+)?$/;

/* the keys of a box: its corner always, its size where the object has one, and how far it is turned */
function boxOf(
  found: Keys,
  what: string,
  sized: boolean,
): { x: number; y: number; width?: number; height?: number; rotation?: number } {
  const box: ReturnType<typeof boxOf> = {
    x: tenth(number(found.get('x'), `${what}, x`)),
    y: tenth(number(found.get('y'), `${what}, y`)),
  };
  for (const side of ['width', 'height'] as const) {
    if (!sized) {
      if (found.has(side)) {
        fail(`${what} has a ${side}, which a label does not have: it is as large as its text.`);
      }
      continue;
    }
    const value = tenth(number(found.get(side), `${what}, ${side}`));
    if (value < 0) {
      fail(`${what}, ${side} is ${value}, and is 0 or more.`);
    }
    box[side] = value;
  }
  if (found.has('rotation')) {
    const rotation = tenth(number(found.get('rotation'), `${what}, rotation`));
    if (rotation <= -180 || rotation > 180) {
      fail(`${what}, rotation is ${rotation}, and is more than -180 and at most 180.`);
    }
    if (rotation !== 0) {
      box.rotation = rotation;
    }
  }
  return box;
}
/* how a line is drawn: its size, its stroke type and its colour, where they are not the default */
function lookOf(found: Keys, what: string): { size?: number; dash?: ScribblesStroke['dash']; colour?: string } {
  const look: ReturnType<typeof lookOf> = {};
  if (found.has('size')) {
    const size = within(found.get('size'), `${what}, size`, SIZE_RANGE);
    if (size !== DEFAULTS.size) {
      look.size = size;
    }
  }
  if (found.has('dash')) {
    const dash = oneOf(found.get('dash'), `${what}, dash`, DASHES);
    if (dash !== DEFAULTS.dash) {
      look.dash = dash;
    }
  }
  if (found.has('colour')) {
    const colour = colourOf(found.get('colour'), `${what}, colour`);
    if (colour !== DEFAULTS.colour) {
      look.colour = colour;
    }
  }
  return look;
}
/* the text of an object and how it is written; own is true for the text a shape and a line carry of their own */
function wordsOf(found: Keys, what: string, own: boolean): ScribblesWords {
  const words: ScribblesWords = {};
  if (found.has('text')) {
    words.text = text(found.get('text'), `${what}, text`);
    if (!words.text) {
      fail(`${what}, text is empty; an object without a text has no text.`);
    }
  } else {
    const without = [...WORDS, 'textColour'].find(key => found.has(key));
    if (without) {
      fail(`${what} has ${without} and no text.`);
    }
    return words;
  }
  if (found.has('font')) {
    const font = oneOf(found.get('font'), `${what}, font`, FONTS);
    if (font !== DEFAULTS.font) {
      words.font = font;
    }
  }
  if (found.has('textSize')) {
    const size = within(found.get('textSize'), `${what}, textSize`, TEXT_SIZE_RANGE);
    if (size !== DEFAULTS.textSize) {
      words.textSize = size;
    }
  }
  if (found.has('weight')) {
    const weight = oneOf(found.get('weight'), `${what}, weight`, WEIGHTS);
    if (weight !== DEFAULTS.weight) {
      words.weight = weight;
    }
  }
  if (found.has('italic') && flag(found.get('italic'), `${what}, italic`)) {
    words.italic = true;
  }
  if (found.has('align')) {
    const align = oneOf(found.get('align'), `${what}, align`, ALIGNS);
    if (align !== (own ? 'centre' : 'left')) {
      words.align = align;
    }
  }
  if (own && found.has('textColour')) {
    const colour = colourOf(found.get('textColour'), `${what}, textColour`);
    if (colour !== DEFAULTS.colour) {
      words.textColour = colour;
    }
  }
  return words;
}
function endOf(node: Node | null | undefined, what: string): ScribblesEnd {
  if (node == null) {
    fail(`${what} is not there: a line has two ends.`);
  }
  const found = once(pairsOf(node, what), what, ['object', 'anchor', 'x', 'y']);
  const end: ScribblesEnd = {
    x: tenth(number(found.get('x'), `${what}, x`)),
    y: tenth(number(found.get('y'), `${what}, y`)),
  };
  if (found.has('object') !== found.has('anchor')) {
    fail(`${what} names an object and an anchor point, or neither.`);
  }
  if (found.has('object')) {
    end.object = text(found.get('object'), `${what}, object`);
    end.anchor = text(found.get('anchor'), `${what}, anchor`);
  }
  return end;
}

/* one object, from the keys of its line; streams holds the streams of a line that were taken out of it as text */
export function objectOf(
  pairs: Array<[string, Node | null]>,
  what: string,
  streams?: Record<string, string>,
): ScribblesObject {
  const all = once(pairs, what, EVERY);
  const type = oneOf(all.get('type'), `${what}, type`, OBJECT_TYPES);
  for (const key of [...all.keys(), ...Object.keys(streams ?? {})]) {
    if (!KEYS[type].includes(key)) {
      fail(`${what} has the key "${key}", which a ${NAMED[type]} does not have.`);
    }
  }
  const id = text(all.get('id'), `${what}, id`);
  if (!ID.test(id)) {
    fail(`${what}, id is "${id}", and is 25 characters of 0-9 and a-z.`);
  }
  const order = number(all.get('order'), `${what}, order`);
  if (!Number.isInteger(order)) {
    fail(`${what}, order is ${order}, and is a whole number.`);
  }
  const has = (key: string): boolean => all.has(key) || (!!streams && Object.hasOwn(streams, key));
  if (type === 'stroke') {
    const box = boxOf(all, what, true) as Required<Pick<ScribblesStroke, 'x' | 'y' | 'width' | 'height'>>;
    const stroke: ScribblesStroke = { id, type, order, ...box, points: [] };
    if (all.has('pen')) {
      const pen = oneOf(all.get('pen'), `${what}, pen`, PENS);
      if (pen !== DEFAULTS.pen) {
        stroke.pen = pen;
      }
    }
    Object.assign(stroke, lookOf(all, what));
    if (!has('points')) {
      fail(`${what} has no points: a stroke is the places the pen was at.`);
    }
    stroke.points = streamOf(all, streams, 'points', what);
    if (stroke.points.length < 2 || stroke.points.length % 2) {
      fail(`${what}, points holds ${stroke.points.length} numbers, and is an even count of at least two.`);
    }
    stroke.points.forEach((value, index) => {
      const most = index % 2 ? stroke.height : stroke.width;
      if (value < -SLACK || value > most + SLACK) {
        fail(`${what}, points holds ${value}, which lies outside the box of the stroke (0 to ${most}).`);
      }
    });
    if (has('widths')) {
      if ((stroke.pen ?? DEFAULTS.pen) !== 'brush') {
        fail(`${what} has widths, which only a brush has.`);
      }
      stroke.widths = streamOf(all, streams, 'widths', what);
      if (stroke.widths.length !== stroke.points.length / 2) {
        fail(`${what}, widths holds ${stroke.widths.length} numbers for ${stroke.points.length / 2} points.`);
      }
      for (const value of stroke.widths) {
        if (value < WIDTH_RANGE[0] || value > WIDTH_RANGE[1]) {
          fail(`${what}, widths holds ${value}, and each is at least ${WIDTH_RANGE[0]} and at most ${WIDTH_RANGE[1]}.`);
        }
      }
    }
    return stroke;
  }
  if (type === 'shape') {
    const box = boxOf(all, what, true) as Required<Pick<ScribblesShape, 'x' | 'y' | 'width' | 'height'>>;
    const shape: ScribblesShape = {
      id,
      type,
      order,
      ...box,
      primitive: text(all.get('primitive'), `${what}, primitive`),
    };
    if (!/^[a-z0-9-]+\/[a-z0-9-]+$/.test(shape.primitive)) {
      fail(`${what}, primitive is "${shape.primitive}", and names a primitive as <group>/<id>.`);
    }
    if (all.has('fill')) {
      const fill = colourOf(all.get('fill'), `${what}, fill`, true);
      if (fill !== DEFAULTS.fill) {
        shape.fill = fill;
      }
    }
    return Object.assign(shape, lookOf(all, what), wordsOf(all, what, true));
  }
  if (type === 'line') {
    const line: ScribblesLine = {
      id,
      type,
      order,
      from: endOf(all.get('from'), `${what}, from`),
      to: endOf(all.get('to'), `${what}, to`),
    };
    if (all.has('route')) {
      const route = oneOf(all.get('route'), `${what}, route`, ROUTES);
      if (route !== DEFAULTS.route) {
        line.route = route;
      }
    }
    for (const key of ['begin', 'end'] as const) {
      if (all.has(key)) {
        const end = oneOf(all.get(key), `${what}, ${key}`, LINE_ENDS);
        if (end !== DEFAULTS.end) {
          line[key] = end;
        }
      }
    }
    if (all.has('bend')) {
      const bend = listed(all.get('bend'), `${what}, bend`).map(item => tenth(number(item, `${what}, bend`)));
      if (bend.length !== 2) {
        fail(`${what}, bend holds ${bend.length} numbers, and is a place: [x, y].`);
      }
      line.bend = [nth(bend, 0), nth(bend, 1)];
    }
    return Object.assign(line, lookOf(all, what), wordsOf(all, what, true));
  }
  const form = all.has('form') ? oneOf(all.get('form'), `${what}, form`, TEXT_FORMS) : DEFAULTS.form;
  const words = wordsOf(all, what, false);
  const says = words.text ?? fail(`${what} has no text: a label and a memo say something.`);
  const label: ScribblesText = { id, type, order, ...boxOf(all, what, form === 'memo'), ...words, text: says };
  if (form !== DEFAULTS.form) {
    label.form = form;
  }
  if (all.has('fill')) {
    if (form !== 'memo') {
      fail(`${what} has a fill, which only a memo has.`);
    }
    const fill = colourOf(all.get('fill'), `${what}, fill`, true);
    if (fill !== DEFAULTS.fill) {
      label.fill = fill;
    }
  }
  if (all.has('colour')) {
    const colour = colourOf(all.get('colour'), `${what}, colour`);
    if (colour !== DEFAULTS.colour) {
      label.colour = colour;
    }
  }
  return label;
}
const NAMED: Record<ScribblesObject['type'], string> = {
  stroke: 'stroke',
  shape: 'shape',
  line: 'connection line',
  text: 'text',
};

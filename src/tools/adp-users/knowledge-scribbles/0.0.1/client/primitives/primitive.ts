/* What a primitive is (spec 100, research R10): a described drawing a shape is made of. It is plain data: what it is
   called, the group the Toolbox shows it in, the size a shape of it is dropped at, the forms it is drawn with in a box
   of 100 by 100, the anchor points a connection line attaches to, and the part of its box a text is written in. The
   descriptions themselves are one file a group (primitives-<group>.ts), and primitives.ts joins them. */
import { leading, nth } from '../../../../../../core/platform/present';

/* the groups, in the order the Toolbox shows them, and what each is called there */
export const PRIMITIVE_GROUPS = ['basic', 'arrows', 'flowchart', 'callouts', 'people', 'symbols'] as const;
export type PrimitiveGroup = (typeof PRIMITIVE_GROUPS)[number];
export const GROUP_NAMES: Readonly<Record<PrimitiveGroup, string>> = {
  basic: 'Basic shapes',
  arrows: 'Arrows',
  flowchart: 'Flowchart',
  callouts: 'Callouts',
  people: 'People and devices',
  symbols: 'Symbols',
};

/* What fills a form: the fill of the shape, which can be none (the default); the colour of the shape's line, for a
   part that is solid whatever the fill, as a dot; or nothing, for a part that is a line alone. Every form is drawn
   with the shape's line around it. */
export type Paint = 'fill' | 'line' | 'none';
interface Painted {
  readonly paint?: Paint;
}
/* One form of a primitive, in a box of 100 by 100 that is stretched to the box of the shape. The corners of a rectangle
   are rounded by a part of its shorter side as it is drawn, so they stay round in every box. A path is written with the
   commands pathParts reads. */
export type Form =
  | (Painted & { readonly is: 'path'; readonly d: string })
  | (Painted & {
      readonly is: 'rect';
      readonly x: number;
      readonly y: number;
      readonly width: number;
      readonly height: number;
      readonly round?: number;
    })
  | (Painted & {
      readonly is: 'ellipse';
      readonly cx: number;
      readonly cy: number;
      readonly rx: number;
      readonly ry: number;
    })
  | (Painted & { readonly is: 'polygon'; readonly points: readonly number[] })
  | { readonly is: 'line'; readonly x1: number; readonly y1: number; readonly x2: number; readonly y2: number };

/* the sides of a box, which are also the ways a line leaves an anchor point */
export const SIDES = ['top', 'right', 'bottom', 'left'] as const;
export type Side = (typeof SIDES)[number];
/* A place of a primitive a connection line attaches to: its id, which a line names, where it is as parts of the box,
   and the side a line leaves it towards. Every primitive has the four that are named for the sides. */
export interface Anchor {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly leaves: Side;
}
export interface Primitive {
  readonly id: string;
  readonly name: string;
  readonly group: PrimitiveGroup;
  /* the size a shape of it is dropped at, at a zoom of 100% */
  readonly width: number;
  readonly height: number;
  readonly forms: readonly Form[];
  readonly anchors: readonly Anchor[];
  /* the part of the box a text of the shape is written in, as parts of the box */
  readonly text: { readonly x: number; readonly y: number; readonly width: number; readonly height: number };
}

/* the four anchor points every primitive has, at the middle of each side of its box, for one that fills its box */
export const BOX_ANCHORS: readonly Anchor[] = [
  { id: 'top', x: 0.5, y: 0, leaves: 'top' },
  { id: 'right', x: 1, y: 0.5, leaves: 'right' },
  { id: 'bottom', x: 0.5, y: 1, leaves: 'bottom' },
  { id: 'left', x: 0, y: 0.5, leaves: 'left' },
];
/* the four anchor points at places of their own: top, right, bottom, left, each as parts of the box */
export const anchorsAt = (
  top: readonly [number, number],
  right: readonly [number, number],
  bottom: readonly [number, number],
  left: readonly [number, number],
): Anchor[] => [top, right, bottom, left].map(([x, y], at) => ({ id: nth(SIDES, at), x, y, leaves: nth(SIDES, at) }));

/* how a shape names a primitive */
export const spelled = (primitive: Pick<Primitive, 'group' | 'id'>): string => `${primitive.group}/${primitive.id}`;

/* how many numbers a command of a path takes */
const TAKES: Readonly<Record<string, number>> = { M: 2, L: 2, Q: 4, C: 6, A: 7, Z: 0 };
export interface PathPart {
  command: string;
  numbers: number[];
}
/* The commands of a path a form is written with, each with its numbers: M and L to a place, Q and C a curve towards
   one or two points to a place, A an arc of an ellipse that is not turned to a place, and Z, which closes. All are
   places of the box and none is counted from the place before, so a path is stretched to any box by its numbers
   alone. Anything else is no path of a primitive, and is said. */
export function pathParts(d: string): PathPart[] {
  const parts: PathPart[] = [];
  const found = d.trim().match(/[A-Za-z]|-?\d*\.?\d+(?:e-?\d+)?|[^\s,]/g) ?? [];
  for (let at = 0; at < found.length;) {
    const command = nth(found, at++);
    const takes = TAKES[command];
    if (takes === undefined) {
      throw new Error(`"${command}" is no command a primitive's path is written with: ${d}`);
    }
    const numbers = found.slice(at, at + takes).map(Number);
    if (numbers.length < takes || numbers.some(number => !Number.isFinite(number))) {
      throw new Error(`${command} takes ${takes} numbers: ${d}`);
    }
    if (command === 'A' && numbers[2] !== 0) {
      throw new Error(`an arc of a primitive's path is not turned: ${d}`);
    }
    at += takes;
    parts.push({ command, numbers });
  }
  if (!parts.length) {
    throw new Error('a path of a primitive is empty');
  }
  return parts;
}

/* The places a form reaches, as the box that holds them is reckoned from: the corners of a rectangle and of the box of
   an ellipse, the ends of a line, the corners of a polygon, and of a path every place it goes to and every point a
   curve is drawn towards. An arc is counted by where it ends. */
export function placesOf(form: Form): Array<[number, number]> {
  if (form.is === 'rect') {
    return [
      [form.x, form.y],
      [form.x + form.width, form.y + form.height],
    ];
  }
  if (form.is === 'ellipse') {
    return [
      [form.cx - form.rx, form.cy - form.ry],
      [form.cx + form.rx, form.cy + form.ry],
    ];
  }
  if (form.is === 'line') {
    return [
      [form.x1, form.y1],
      [form.x2, form.y2],
    ];
  }
  const places: Array<[number, number]> = [];
  const pairs = (numbers: readonly number[]): void => {
    for (let at = 0; at + 1 < numbers.length; at += 2) {
      places.push([nth(numbers, at), nth(numbers, at + 1)]);
    }
  };
  if (form.is === 'polygon') {
    pairs(form.points);
  } else {
    for (const { command, numbers } of pathParts(form.d)) {
      pairs(command === 'A' ? numbers.slice(5) : numbers);
    }
  }
  return places;
}

/* a number as it is drawn: to a hundredth */
const hundredth = (value: number): number => Math.round(value * 100) / 100 || 0;
/* A form as it is drawn in a box: its numbers, where an SVG element takes them. */
export type Stretched =
  | { is: 'path'; d: string }
  | { is: 'rect'; x: number; y: number; width: number; height: number; rx: number }
  | { is: 'ellipse'; cx: number; cy: number; rx: number; ry: number }
  | { is: 'polygon'; points: string }
  | { is: 'line'; x1: number; y1: number; x2: number; y2: number };
/* A form stretched from its box of 100 by 100 to a box of a width and a height, by its numbers and not by a transform,
   so that the line it is drawn with is as wide in a small shape as in a large one, and as wide across as down. The
   corners of a rectangle are rounded by a part of its shorter side as it is drawn. */
export function stretched(form: Form, width: number, height: number): Stretched {
  const across = (x: number): number => hundredth((x * width) / 100);
  const down = (y: number): number => hundredth((y * height) / 100);
  if (form.is === 'rect') {
    const [wide, high] = [across(form.width), down(form.height)];
    return {
      is: 'rect',
      x: across(form.x),
      y: down(form.y),
      width: wide,
      height: high,
      rx: hundredth((form.round ?? 0) * Math.min(wide, high)),
    };
  }
  if (form.is === 'ellipse') {
    return { is: 'ellipse', cx: across(form.cx), cy: down(form.cy), rx: across(form.rx), ry: down(form.ry) };
  }
  if (form.is === 'line') {
    return { is: 'line', x1: across(form.x1), y1: down(form.y1), x2: across(form.x2), y2: down(form.y2) };
  }
  const pairs = (numbers: readonly number[]): number[] =>
    numbers.map((value, at) => (at % 2 ? down(value) : across(value)));
  if (form.is === 'polygon') {
    const places = pairs(form.points);
    return {
      is: 'polygon',
      points: Array.from({ length: places.length / 2 }, (_, at) => `${places[2 * at]},${places[2 * at + 1]}`).join(' '),
    };
  }
  return {
    is: 'path',
    d: pathParts(form.d)
      .map(({ command, numbers }) =>
        [
          command,
          /* an arc: its radii and its end are stretched, and what says which arc it is stays */
          ...(command === 'A'
            ? [...pairs(numbers.slice(0, 2)), ...numbers.slice(2, 5), ...pairs(numbers.slice(5))]
            : pairs(numbers)),
        ].join(' '),
      )
      .join(' '),
  };
}

/* a line of an outline: the places it goes through, x, y, x, y and so on, and whether it comes back to its first */
export interface Outline {
  points: number[];
  closed: boolean;
}
/* how many short lines a curve of a path, a quarter of a round corner and a whole ellipse are followed with */
const CURVE_LINES = 12;
const CORNER_LINES = 6;
const ELLIPSE_LINES = 48;
/* the places of an arc of an ellipse about a middle, from an angle by so much, without where it starts */
function along(
  midX: number,
  midY: number,
  radiusX: number,
  radiusY: number,
  from: number,
  by: number,
  lines: number,
): number[] {
  const places: number[] = [];
  for (let step = 1; step <= lines; step++) {
    const angle = from + (by * step) / lines;
    places.push(midX + radiusX * Math.cos(angle), midY + radiusY * Math.sin(angle));
  }
  return places;
}
/* The places of an arc of a path from a place to its end, without the place it starts at: the middle of its ellipse
   and its two angles are worked out from its ends, as SVG says an arc that is not turned is. Radii that are too
   short to reach are made as long as they need to be. */
function arcTo(fromX: number, fromY: number, arc: readonly number[]): number[] {
  const [radiusX, radiusY, , large, sweep, toX, toY] = leading(arc, 7);
  let [rx, ry] = [Math.abs(radiusX), Math.abs(radiusY)];
  if (!rx || !ry || (fromX === toX && fromY === toY)) {
    return [toX, toY];
  }
  const [halfX, halfY] = [(fromX - toX) / 2, (fromY - toY) / 2];
  const short = Math.sqrt((halfX / rx) ** 2 + (halfY / ry) ** 2);
  if (short > 1) {
    [rx, ry] = [rx * short, ry * short];
  }
  const under = (rx * halfY) ** 2 + (ry * halfX) ** 2;
  const away = (large !== sweep ? 1 : -1) * Math.sqrt(Math.max(0, ((rx * ry) ** 2 - under) / under));
  const [offX, offY] = [(away * rx * halfY) / ry, (-away * ry * halfX) / rx];
  const [midX, midY] = [offX + (fromX + toX) / 2, offY + (fromY + toY) / 2];
  const from = Math.atan2((halfY - offY) / ry, (halfX - offX) / rx);
  let by = Math.atan2((-halfY - offY) / ry, (-halfX - offX) / rx) - from;
  if (!sweep && by > 0) {
    by -= 2 * Math.PI;
  }
  if (sweep && by < 0) {
    by += 2 * Math.PI;
  }
  const places = along(midX, midY, rx, ry, from, by, Math.max(1, Math.ceil(Math.abs(by) / (Math.PI / CURVE_LINES))));
  /* the last is the end as the path says it, and not as the angles come to it */
  places.splice(-2, 2, toX, toY);
  return places;
}
/* The outline of a form in a box of a width and a height: the lines it is drawn with, a curve as short lines along
   it. It is what a place is held against to say whether it is on a shape that has no fill, and is not what is drawn:
   the numbers are not rounded. A path is a line for every place it moves to. */
export function outlined(form: Form, width: number, height: number): Outline[] {
  const [across, down] = [width / 100, height / 100];
  if (form.is === 'line') {
    return [{ points: [form.x1 * across, form.y1 * down, form.x2 * across, form.y2 * down], closed: false }];
  }
  if (form.is === 'polygon') {
    return [{ points: form.points.map((value, at) => value * (at % 2 ? down : across)), closed: true }];
  }
  if (form.is === 'ellipse') {
    return [
      {
        points: along(
          form.cx * across,
          form.cy * down,
          form.rx * across,
          form.ry * down,
          0,
          2 * Math.PI,
          ELLIPSE_LINES,
        ),
        closed: true,
      },
    ];
  }
  if (form.is === 'rect') {
    const [left, top, wide, high] = [form.x * across, form.y * down, form.width * across, form.height * down];
    const [right, bottom] = [left + wide, top + high];
    const round = (form.round ?? 0) * Math.min(wide, high);
    if (!round) {
      return [{ points: [left, top, right, top, right, bottom, left, bottom], closed: true }];
    }
    const quarter = Math.PI / 2;
    /* from the end of the top side around: each corner from where its side ends, then the quarter of its circle */
    const corner = (midX: number, midY: number, from: number): number[] => [
      midX + round * Math.cos(from),
      midY + round * Math.sin(from),
      ...along(midX, midY, round, round, from, quarter, CORNER_LINES),
    ];
    return [
      {
        points: [
          ...corner(right - round, top + round, -quarter),
          ...corner(right - round, bottom - round, 0),
          ...corner(left + round, bottom - round, quarter),
          ...corner(left + round, top + round, 2 * quarter),
        ],
        closed: true,
      },
    ];
  }
  const lines: Outline[] = [];
  let line: Outline | undefined;
  const last = (): [number, number] => (line ? (line.points.slice(-2) as [number, number]) : [0, 0]);
  for (const { command, numbers } of pathParts(form.d)) {
    if (command === 'Z') {
      if (line) {
        line.closed = true;
      }
      /* what follows a part that is closed starts where that part started */
      line = line && { points: line.points.slice(0, 2), closed: false };
      continue;
    }
    /* the places of a command, which every one but an arc has as its numbers */
    const scaled = numbers.map((value, at) => value * (at % 2 ? down : across));
    if (command === 'M' || !line) {
      line = { points: command === 'M' ? scaled : [0, 0], closed: false };
      lines.push(line);
      if (command === 'M') {
        continue;
      }
    } else if (!lines.includes(line)) {
      lines.push(line);
    }
    const [fromX, fromY] = last();
    if (command === 'L') {
      line.points.push(...scaled);
    } else if (command === 'A')
    /* an arc has its end after what says which arc it is: its numbers are not places one after the other */
    {
      line.points.push(
        ...arcTo(fromX, fromY, [
          nth(numbers, 0) * across,
          nth(numbers, 1) * down,
          0,
          nth(numbers, 3),
          nth(numbers, 4),
          nth(numbers, 5) * across,
          nth(numbers, 6) * down,
        ]),
      );
    } else {
      for (let step = 1; step <= CURVE_LINES; step++) {
        const [part, rest] = [step / CURVE_LINES, 1 - step / CURVE_LINES];
        /* how much of each of its points a place of the curve is: of its start, of what it is drawn towards, its end */
        const shares =
          command === 'Q'
            ? [rest * rest, 2 * rest * part, part * part]
            : [rest ** 3, 3 * rest * rest * part, 3 * rest * part * part, part ** 3];
        const places = [fromX, fromY, ...scaled];
        line.points.push(
          shares.reduce((sum, share, at) => sum + share * nth(places, 2 * at), 0),
          shares.reduce((sum, share, at) => sum + share * nth(places, 2 * at + 1), 0),
        );
      }
    }
  }
  return lines.filter(part => part.points.length >= 4);
}

/* The transformations of SVG, as the six numbers of a matrix (a b c d e f): read from the transform an element is
   written with, multiplied and turned round, and written in the shortest way a person would write them (translate,
   rotate about a point, translate and scale, else matrix). */
import { present } from '../../../../../core/platform/present';

export interface Point {
  readonly x: number;
  readonly y: number;
}
export interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}
/* x' = a x + c y + e, y' = b x + d y + f */
export interface Matrix {
  readonly a: number;
  readonly b: number;
  readonly c: number;
  readonly d: number;
  readonly e: number;
  readonly f: number;
}
const ORIGIN: Point = { x: 0, y: 0 };
export const IDENTITY: Matrix = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };

const NEAR = 1e-9;
const near = (one: number, other: number, by = NEAR): boolean => Math.abs(one - other) <= by;

/** What applies the second and then the first, as SVG nests them. */
export const times = (m: Matrix, n: Matrix): Matrix => ({
  a: m.a * n.a + m.c * n.b,
  b: m.b * n.a + m.d * n.b,
  c: m.a * n.c + m.c * n.d,
  d: m.b * n.c + m.d * n.d,
  e: m.a * n.e + m.c * n.f + m.e,
  f: m.b * n.e + m.d * n.f + m.f,
});
/** The matrix that takes another back; none where it flattens everything. */
export function inverse(m: Matrix): Matrix | undefined {
  const area = m.a * m.d - m.b * m.c;
  if (!Number.isFinite(area) || Math.abs(area) < 1e-14) {
    return undefined;
  }
  return {
    a: m.d / area,
    b: -m.b / area,
    c: -m.c / area,
    d: m.a / area,
    e: (m.c * m.f - m.d * m.e) / area,
    f: (m.b * m.e - m.a * m.f) / area,
  };
}
export const onto = (m: Matrix, at: Point): Point => ({
  x: m.a * at.x + m.c * at.y + m.e,
  y: m.b * at.x + m.d * at.y + m.f,
});

export const moved = (x: number, y: number): Matrix => ({ ...IDENTITY, e: x, f: y });
export const scaled = (x: number, y: number, about: Point = ORIGIN): Matrix => ({
  a: x,
  b: 0,
  c: 0,
  d: y,
  e: about.x - x * about.x,
  f: about.y - y * about.y,
});
/* The matrix that turns by degrees about a point. */
export function turned(degrees: number, about: Point = ORIGIN): Matrix {
  const angle = (degrees * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return {
    a: cos,
    b: sin,
    c: -sin,
    d: cos,
    e: about.x - cos * about.x + sin * about.y,
    f: about.y - sin * about.x - cos * about.y,
  };
}

export const isIdentity = (m: Matrix): boolean => isMove(m) && near(m.e, 0) && near(m.f, 0);
/* only moves */
export const isMove = (m: Matrix): boolean => near(m.a, 1) && near(m.d, 1) && near(m.b, 0) && near(m.c, 0);
/* moves and makes larger or smaller, without turning or slanting */
export const isUpright = (m: Matrix): boolean => near(m.b, 0) && near(m.c, 0);
/* how far a matrix turns, in degrees, where it does not slant */
export const angleOf = (m: Matrix): number => (Math.atan2(m.b, m.a) * 180) / Math.PI;

const CORNERS = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
] as const;
export const cornersOf = (box: Box): Point[] =>
  CORNERS.map(([x, y]) => ({ x: box.x + x * box.width, y: box.y + y * box.height }));
/** The box around some points; none for none. */
export function boxAround(points: readonly Point[]): Box | undefined {
  if (!points.length) {
    return undefined;
  }
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const { x, y } of points) {
    left = Math.min(left, x);
    top = Math.min(top, y);
    right = Math.max(right, x);
    bottom = Math.max(bottom, y);
  }
  return { x: left, y: top, width: right - left, height: bottom - top };
}
/** The box around a box that is transformed. */
export const boxOnto = (m: Matrix, box: Box): Box =>
  present(boxAround(cornersOf(box).map(corner => onto(m, corner))), 'the box around four corners');
/** The box around several boxes; none for none. */
export const boxOf = (boxes: readonly Box[]): Box | undefined => boxAround(boxes.flatMap(cornersOf));
export const middleOf = (box: Box): Point => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });

/** A number as it is written: with so many places at most, and no more than it needs. */
export function said(value: number, places = 3): string {
  const text = value.toFixed(places);
  const short = text.includes('.') ? text.replace(/\.0+$|(?<!0)0+$/, '') : text;
  return short === '-0' ? '0' : short;
}

const NUMBER = /[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/y;
const BETWEEN = /[\s,]*/y;
/** The numbers of a list as SVG writes them ("0,0 10 20.5-3"); none where it holds anything else. */
export function numbersOf(text: string): number[] | undefined {
  const found: number[] = [];
  let at = 0;
  while (at < text.length) {
    BETWEEN.lastIndex = at;
    at += present(BETWEEN.exec(text), 'BETWEEN.exec(text)')[0].length;
    if (at >= text.length) {
      break;
    }
    NUMBER.lastIndex = at;
    const match = NUMBER.exec(text);
    if (!match) {
      return undefined;
    }
    found.push(Number(match[0]));
    at += match[0].length;
  }
  return found;
}

const STEP = /\s*(?:,\s*)?(matrix|translate|scale|rotate|skewX|skewY)\s*\(([^)]*)\)/y;
/* how many numbers each takes */
const TAKES: Readonly<Record<string, readonly number[]>> = {
  matrix: [6],
  translate: [1, 2],
  scale: [1, 2],
  rotate: [1, 3],
  skewX: [1],
  skewY: [1],
};
function stepOf(name: string, n: readonly number[]): Matrix {
  const [first = 0, second, third] = n;
  switch (name) {
    case 'matrix': {
      const [a = 1, b = 0, c = 0, d = 1, e = 0, f = 0] = n;
      return { a, b, c, d, e, f };
    }
    case 'translate':
      return moved(first, second ?? 0);
    case 'scale':
      return scaled(first, second ?? first);
    case 'rotate':
      return turned(first, { x: second ?? 0, y: third ?? 0 });
    case 'skewX':
      return { ...IDENTITY, c: Math.tan((first * Math.PI) / 180) };
    default:
      return { ...IDENTITY, b: Math.tan((first * Math.PI) / 180) };
  }
}
/** The matrix of a transform as it is written; none where it cannot be read. */
export function readTransform(text: string | undefined): Matrix | undefined {
  if (text === undefined || !text.trim() || text.trim() === 'none') {
    return IDENTITY;
  }
  let at = 0;
  let whole = IDENTITY;
  while (text.slice(at).trim()) {
    STEP.lastIndex = at;
    const match = STEP.exec(text);
    const name = match?.[1] ?? '';
    const numbers = match && numbersOf(match[2] ?? '');
    if (!match || !numbers || !TAKES[name]?.includes(numbers.length)) {
      return undefined;
    }
    whole = times(whole, stepOf(name, numbers));
    at += match[0].length;
  }
  return whole;
}

/** A matrix as it is written in a transform, in the shortest form that says it; empty for one that does nothing. */
export function writeTransform(m: Matrix, places = 3): string {
  const n = (value: number): string => said(value, places);
  const factor = (value: number): string => said(value, 5);
  if (isMove(m)) {
    return n(m.e) === '0' && n(m.f) === '0' ? '' : `translate(${n(m.e)} ${n(m.f)})`;
  }
  if (isUpright(m)) {
    const size = near(m.a, m.d, 1e-6) ? `scale(${factor(m.a)})` : `scale(${factor(m.a)} ${factor(m.d)})`;
    return n(m.e) === '0' && n(m.f) === '0' ? size : `translate(${n(m.e)} ${n(m.f)}) ${size}`;
  }
  /* a turn about a point: the point that stays where it is */
  if (near(m.a, m.d, 1e-6) && near(m.b, -m.c, 1e-6) && near(m.a * m.a + m.b * m.b, 1, 1e-6)) {
    const about = 2 - 2 * m.a;
    const x = (m.e * (1 - m.a) - m.b * m.f) / about;
    const y = (m.f * (1 - m.a) + m.b * m.e) / about;
    return n(x) === '0' && n(y) === '0'
      ? `rotate(${factor(angleOf(m))})`
      : `rotate(${factor(angleOf(m))} ${n(x)} ${n(y)})`;
  }
  return `matrix(${[m.a, m.b, m.c, m.d].map(factor).join(' ')} ${n(m.e)} ${n(m.f)})`;
}

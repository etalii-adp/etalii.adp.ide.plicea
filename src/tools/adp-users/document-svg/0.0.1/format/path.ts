/* The data of a path (the d of SVG): read as its commands, made absolute, moved and transformed, and worked on by its
   points. A path that is only moved keeps its commands as they were written, relative ones and all; what changes it
   otherwise writes it with the absolute commands M, L, C, Q, A and Z. */
import { boxAround, IDENTITY, onto, said, times, turned, type Box, type Matrix, type Point } from './matrix';
import { present } from '../../../../../core/platform/present';

/* a command as it is written: its letter and its numbers, once for every time it is repeated */
export interface Command {
  readonly letter: string;
  readonly numbers: readonly number[];
}
/* a piece of a path in absolute places: each ends where the next one starts */
export type Segment =
  | { readonly type: 'M' | 'L'; readonly to: Point }
  | { readonly type: 'C'; readonly c1: Point; readonly c2: Point; readonly to: Point }
  | { readonly type: 'Q'; readonly c: Point; readonly to: Point }
  | {
      readonly type: 'A';
      readonly rx: number;
      readonly ry: number;
      readonly angle: number;
      readonly large: boolean;
      readonly sweep: boolean;
      readonly to: Point;
    }
  | { readonly type: 'Z'; readonly to: Point };

const TAKES: Readonly<Record<string, number>> = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };
const NUMBER = /[\s,]*([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/y;
/* the two flags of an arc may be written without anything between them and the number after them */
const FLAG = /[\s,]*([01])/y;
const LETTER = /[\s,]*([MmLlHhVvCcSsQqTtAaZz])/y;

/** The commands of a path's data; at says where reading it stopped, where it cannot be read to its end. */
export function readPath(d: string): { readonly commands: readonly Command[]; readonly at?: number } {
  const commands: Command[] = [];
  let at = 0;
  const next = (by: RegExp): string | undefined => {
    by.lastIndex = at;
    const match = by.exec(d);
    if (!match) {
      return undefined;
    }
    at += match[0].length;
    return match[1];
  };
  while (d.slice(at).trim()) {
    const written = next(LETTER);
    if (!written || (!commands.length && written.toUpperCase() !== 'M')) {
      return { commands, at };
    }
    const takes = present(TAKES[written.toUpperCase()], 'TAKES[written.toUpperCase()]');
    let letter = written;
    if (!takes) {
      commands.push({ letter, numbers: [] });
      continue;
    }
    for (let times = 0; ; times++) {
      const numbers: number[] = [];
      while (numbers.length < takes) {
        const isFlag = takes === 7 && (numbers.length === 3 || numbers.length === 4);
        const found = next(isFlag ? FLAG : NUMBER);
        if (found === undefined) {
          break;
        }
        numbers.push(Number(found));
      }
      if (numbers.length === takes) {
        commands.push({ letter, numbers });
        /* what follows a move without a letter is drawn to */
        letter = letter === 'M' ? 'L' : letter === 'm' ? 'l' : letter;
        continue;
      }
      if (numbers.length || !times) {
        return { commands, at };
      }
      break;
    }
  }
  return { commands };
}

const plus = (a: Point, b: Point): Point => ({ x: a.x + b.x, y: a.y + b.y });
const mirrored = (of: Point, about: Point): Point => ({ x: 2 * about.x - of.x, y: 2 * about.y - of.y });

/** The commands in absolute places, each with the letters that need no command before them. */
export function segmentsOf(commands: readonly Command[]): Segment[] {
  const found: Segment[] = [];
  let here: Point = { x: 0, y: 0 };
  let start = here;
  /* the last control point, which S and T mirror */
  let cubic: Point | undefined;
  let quadratic: Point | undefined;
  for (const { letter, numbers } of commands) {
    const [a = 0, b = 0, c = 0, d = 0, e = 0, f = 0, g = 0] = numbers;
    const from = letter === letter.toLowerCase() ? here : { x: 0, y: 0 };
    const at = (x: number, y: number): Point => plus(from, { x, y });
    const [cubicWas, quadraticWas] = [cubic, quadratic];
    cubic = undefined;
    quadratic = undefined;
    switch (letter.toUpperCase()) {
      case 'M':
        here = at(a, b);
        start = here;
        found.push({ type: 'M', to: here });
        break;
      case 'L':
        here = at(a, b);
        found.push({ type: 'L', to: here });
        break;
      case 'H':
        here = { x: from.x + a, y: here.y };
        found.push({ type: 'L', to: here });
        break;
      case 'V':
        here = { x: here.x, y: from.y + a };
        found.push({ type: 'L', to: here });
        break;
      case 'C':
        cubic = at(c, d);
        found.push({ type: 'C', c1: at(a, b), c2: cubic, to: at(e, f) });
        here = at(e, f);
        break;
      case 'S':
        cubic = at(a, b);
        found.push({ type: 'C', c1: cubicWas ? mirrored(cubicWas, here) : here, c2: cubic, to: at(c, d) });
        here = at(c, d);
        break;
      case 'Q':
        quadratic = at(a, b);
        found.push({ type: 'Q', c: quadratic, to: at(c, d) });
        here = at(c, d);
        break;
      case 'T':
        quadratic = quadraticWas ? mirrored(quadraticWas, here) : here;
        found.push({ type: 'Q', c: quadratic, to: at(a, b) });
        here = at(a, b);
        break;
      case 'A':
        here = at(f, g);
        found.push({ type: 'A', rx: Math.abs(a), ry: Math.abs(b), angle: c, large: !!d, sweep: !!e, to: here });
        break;
      default:
        here = start;
        found.push({ type: 'Z', to: start });
    }
  }
  return found;
}

/** The data of a path, from its segments. */
export function writeSegments(segments: readonly Segment[], places = 3): string {
  const p = ({ x, y }: Point): string => `${said(x, places)} ${said(y, places)}`;
  return segments
    .map(one => {
      switch (one.type) {
        case 'C':
          return `C${p(one.c1)} ${p(one.c2)} ${p(one.to)}`;
        case 'Q':
          return `Q${p(one.c)} ${p(one.to)}`;
        case 'A':
          return `A${said(one.rx, places)} ${said(one.ry, places)} ${said(one.angle, places)} ${one.large ? 1 : 0} ${one.sweep ? 1 : 0} ${p(one.to)}`;
        case 'Z':
          return 'Z';
        default:
          return one.type + p(one.to);
      }
    })
    .join(' ');
}

/* the numbers of an absolute command that are places across and down, moved */
function shifted({ letter, numbers }: Command, dx: number, dy: number): number[] {
  switch (letter) {
    case 'H':
      return numbers.map(one => one + dx);
    case 'V':
      return numbers.map(one => one + dy);
    case 'A':
      return numbers.map((one, i) => (i === 5 ? one + dx : i === 6 ? one + dy : one));
    default:
      return numbers.map((one, i) => one + (i % 2 ? dy : dx));
  }
}
/** The data of a path that is moved: its commands as they were, with its absolute places moved. */
export function movedPath(commands: readonly Command[], dx: number, dy: number, places = 3): string {
  return commands
    .map((command, i) => {
      const absolute = command.letter === command.letter.toUpperCase();
      /* the first move is absolute, however it is written */
      const numbers =
        absolute || !i ? shifted({ ...command, letter: i ? command.letter : 'M' }, dx, dy) : command.numbers;
      return command.letter + numbers.map(one => said(one, places)).join(' ');
    })
    .join('');
}

/* an arc as curves (the appendix of SVG on arcs: from its ends to its middle), each of a quarter turn at most */
export function curvesOfArc(from: Point, arc: Extract<Segment, { type: 'A' }>): Segment[] {
  const { to } = arc;
  if (!arc.rx || !arc.ry || (from.x === to.x && from.y === to.y)) {
    return [{ type: 'L', to }];
  }
  const back = turned(-arc.angle);
  const half = onto(back, { x: (from.x - to.x) / 2, y: (from.y - to.y) / 2 });
  let { rx, ry } = arc;
  const short = (half.x / rx) ** 2 + (half.y / ry) ** 2;
  if (short > 1) {
    rx *= Math.sqrt(short);
    ry *= Math.sqrt(short);
  }
  const over = (rx * half.y) ** 2 + (ry * half.x) ** 2;
  const root = Math.sqrt(Math.max(0, ((rx * ry) ** 2 - over) / over)) * (arc.large === arc.sweep ? -1 : 1);
  const middle = { x: (root * rx * half.y) / ry, y: (-root * ry * half.x) / rx };
  const first = Math.atan2((half.y - middle.y) / ry, (half.x - middle.x) / rx);
  let turn = Math.atan2((-half.y - middle.y) / ry, (-half.x - middle.x) / rx) - first;
  if (arc.sweep && turn < 0) {
    turn += 2 * Math.PI;
  } else if (!arc.sweep && turn > 0) {
    turn -= 2 * Math.PI;
  }
  const place = times(
    { ...IDENTITY, e: (from.x + to.x) / 2, f: (from.y + to.y) / 2 },
    times(turned(arc.angle), { a: rx, b: 0, c: 0, d: ry, e: middle.x, f: middle.y }),
  );
  const count = Math.max(1, Math.ceil(Math.abs(turn) / (Math.PI / 2) - 1e-9));
  const step = turn / count;
  const reach = (4 / 3) * Math.tan(step / 4);
  return Array.from({ length: count }, (_, i): Segment => {
    const [a, b] = [first + i * step, first + (i + 1) * step];
    const [ca, sa, cb, sb] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b)];
    return {
      type: 'C',
      c1: onto(place, { x: ca - reach * sa, y: sa + reach * ca }),
      c2: onto(place, { x: cb + reach * sb, y: sb - reach * cb }),
      to: i === count - 1 ? to : onto(place, { x: cb, y: sb }),
    };
  });
}

/** The segments transformed: an arc stays one where the matrix keeps its shape, and becomes curves where it does not. */
export function transformedPath(segments: readonly Segment[], m: Matrix): Segment[] {
  const by = (at: Point): Point => onto(m, at);
  const size = Math.hypot(m.a, m.b);
  const even =
    Math.abs(size - Math.hypot(m.c, m.d)) < 1e-6 * size && Math.abs(m.a * m.c + m.b * m.d) < 1e-6 * size * size;
  const flips = m.a * m.d - m.b * m.c < 0;
  const found: Segment[] = [];
  let here: Point = { x: 0, y: 0 };
  for (const one of segments) {
    if (one.type === 'C') {
      found.push({ type: 'C', c1: by(one.c1), c2: by(one.c2), to: by(one.to) });
    } else if (one.type === 'Q') {
      found.push({ type: 'Q', c: by(one.c), to: by(one.to) });
    } else if (one.type !== 'A') {
      found.push({ type: one.type, to: by(one.to) });
    } else if (even) {
      const turn = (Math.atan2(m.b, m.a) * 180) / Math.PI;
      found.push({
        ...one,
        rx: one.rx * size,
        ry: one.ry * size,
        angle: one.rx === one.ry ? 0 : flips ? turn - one.angle : turn + one.angle,
        sweep: flips ? !one.sweep : one.sweep,
        to: by(one.to),
      });
    } else {
      found.push(...transformedPath(curvesOfArc(here, one), m));
    }
    here = one.to;
  }
  return found;
}

/* where a curve of one coordinate turns round, between its ends */
function turnsOf(p0: number, p1: number, p2: number, p3: number): number[] {
  const a = -p0 + 3 * p1 - 3 * p2 + p3;
  const b = 2 * (p0 - 2 * p1 + p2);
  const c = p1 - p0;
  if (Math.abs(a) < 1e-12) {
    return Math.abs(b) < 1e-12 ? [] : [-c / b];
  }
  const under = b * b - 4 * a * c;
  return under < 0 ? [] : [(-b + Math.sqrt(under)) / (2 * a), (-b - Math.sqrt(under)) / (2 * a)];
}
const cubicAt = (p0: number, p1: number, p2: number, p3: number, t: number): number =>
  (1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * p1 + 3 * (1 - t) * t * t * p2 + t ** 3 * p3;
const between = (a: Point, b: Point, t: number): Point => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
/* a quadratic curve as a cubic one */
const raised = (from: Point, one: Extract<Segment, { type: 'Q' }>): Extract<Segment, { type: 'C' }> => ({
  type: 'C',
  c1: between(from, one.c, 2 / 3),
  c2: between(one.to, one.c, 2 / 3),
  to: one.to,
});

/** The box around a path, exact for its curves; none for an empty one. */
export function boxOfPath(segments: readonly Segment[]): Box | undefined {
  const points: Point[] = [];
  let here: Point = { x: 0, y: 0 };
  const curve = (one: Extract<Segment, { type: 'C' }>): void => {
    const [x, y] = [
      [here.x, one.c1.x, one.c2.x, one.to.x],
      [here.y, one.c1.y, one.c2.y, one.to.y],
    ] as [[number, number, number, number], [number, number, number, number]];
    for (const t of [...turnsOf(...x), ...turnsOf(...y)]) {
      if (t > 0 && t < 1) {
        points.push({ x: cubicAt(...x, t), y: cubicAt(...y, t) });
      }
    }
    points.push(one.to);
    here = one.to;
  };
  for (const one of segments) {
    if (one.type === 'C') {
      curve(one);
    } else if (one.type === 'Q') {
      curve(raised(here, one));
    } else if (one.type === 'A') {
      for (const part of curvesOfArc(here, one)) {
        if (part.type === 'C') {
          curve(part);
        }
      }
    }
    points.push(one.to);
    here = one.to;
  }
  return boxAround(points);
}

/* ---- the points of a path ----------------------------------------------------------------------------------------- */

/* a point that is dragged: the end of a segment, or one of its handles, with the point a handle belongs to */
export interface PathPoint {
  readonly segment: number;
  readonly part: 'to' | 'c1' | 'c2' | 'c';
  readonly at: Point;
  readonly of?: Point;
}
/** The points of a path, each with its place: the ends of its segments and the handles of its curves. */
export function pointsOf(segments: readonly Segment[]): PathPoint[] {
  const found: PathPoint[] = [];
  let here: Point = { x: 0, y: 0 };
  segments.forEach((one, segment) => {
    if (one.type === 'C') {
      found.push({ segment, part: 'c1', at: one.c1, of: here }, { segment, part: 'c2', at: one.c2, of: one.to });
    } else if (one.type === 'Q') {
      found.push({ segment, part: 'c', at: one.c, of: one.to });
    }
    if (one.type !== 'Z') {
      found.push({ segment, part: 'to', at: one.to });
    }
    here = one.to;
  });
  return found;
}
/* a closing segment ends where its part of the path starts */
function closed(segments: readonly Segment[]): Segment[] {
  let start: Point = { x: 0, y: 0 };
  return segments.map(one => {
    if (one.type === 'M') {
      start = one.to;
    }
    return one.type === 'Z' ? { type: 'Z', to: start } : one;
  });
}
/** A path with one of its points somewhere else; the end of a segment takes the handles beside it along. */
export function withPoint(
  segments: readonly Segment[],
  segment: number,
  part: PathPoint['part'],
  to: Point,
): Segment[] {
  const one = segments[segment];
  if (!one || one.type === 'Z') {
    throw new Error('The path no longer has this point.');
  }
  const now = [...segments];
  if (part !== 'to') {
    now[segment] = { ...one, [part]: to } as Segment;
    return now;
  }
  const by = { x: to.x - one.to.x, y: to.y - one.to.y };
  now[segment] = one.type === 'C' ? { ...one, c2: plus(one.c2, by), to } : ({ ...one, to } as Segment);
  const next = now[segment + 1];
  if (next?.type === 'C') {
    now[segment + 1] = { ...next, c1: plus(next.c1, by) };
  }
  return closed(now);
}
/** A path with a point more, in the middle of a segment (or as far along it as t says), which keeps its shape. */
export function withPointAdded(segments: readonly Segment[], segment: number, t = 0.5): Segment[] {
  const one = segments[segment];
  const from = segments[segment - 1]?.to;
  if (!one || !from || one.type === 'M') {
    throw new Error('A point is added between two points of a path.');
  }
  const now = [...segments];
  if (one.type !== 'A' && one.type !== 'Q' && one.type !== 'C') {
    now.splice(segment, 0, { type: 'L', to: between(from, one.to, t) });
    return now;
  }
  if (one.type === 'A') {
    const curves = curvesOfArc(from, one);
    now.splice(segment, 1, ...curves);
    return curves.length > 1 ? now : withPointAdded(now, segment, t);
  }
  if (one.type === 'Q') {
    const a = between(from, one.c, t);
    const b = between(one.c, one.to, t);
    now.splice(segment, 1, { type: 'Q', c: a, to: between(a, b, t) }, { type: 'Q', c: b, to: one.to });
    return now;
  }
  const [a, b, c] = [between(from, one.c1, t), between(one.c1, one.c2, t), between(one.c2, one.to, t)];
  const [d, e] = [between(a, b, t), between(b, c, t)];
  now.splice(segment, 1, { type: 'C', c1: a, c2: d, to: between(d, e, t) }, { type: 'C', c1: e, c2: c, to: one.to });
  return now;
}
/** The segment of a path that passes nearest to a place, and how far along it that is. */
export function nearest(segments: readonly Segment[], place: Point): { segment: number; t: number } {
  let best = { segment: 1, t: 0.5, far: Infinity };
  segments.forEach((one, segment) => {
    const from = segments[segment - 1]?.to;
    if (!from || one.type === 'M') {
      return;
    }
    for (let i = 1; i < STEPS; i++) {
      const t = i / STEPS;
      const at = alongOf(from, one, t);
      const far = Math.hypot(at.x - place.x, at.y - place.y);
      if (far < best.far) {
        best = { segment, t, far };
      }
    }
  });
  return { segment: best.segment, t: best.t };
}
const STEPS = 40;
/* the place so far along a segment; an arc is taken for the line between its ends */
function alongOf(from: Point, one: Segment, t: number): Point {
  if (one.type === 'Q') {
    return alongOf(from, raised(from, one), t);
  }
  return one.type === 'C'
    ? {
        x: cubicAt(from.x, one.c1.x, one.c2.x, one.to.x, t),
        y: cubicAt(from.y, one.c1.y, one.c2.y, one.to.y, t),
      }
    : between(from, one.to, t);
}
/** A path without one of its points; where it starts a part of the path, the next one starts it. */
export function withoutPoint(segments: readonly Segment[], segment: number): Segment[] {
  const one = segments[segment];
  if (!one || one.type === 'Z') {
    throw new Error('The path no longer has this point.');
  }
  if (segments.filter(each => each.type !== 'Z').length <= 2) {
    throw new Error('A path has two points at least. Delete the path itself instead.');
  }
  const now = [...segments];
  const next = now[segment + 1];
  if (one.type === 'M' && next && next.type !== 'M' && next.type !== 'Z') {
    now.splice(segment, 2, { type: 'M', to: next.to });
  } else if (one.type === 'C' && next?.type === 'C') {
    now.splice(segment, 2, { ...next, c1: one.c1 });
  } else {
    now.splice(segment, 1);
  }
  return closed(now);
}
/** A path whose segment is a curve or a straight line. */
export function withCurve(segments: readonly Segment[], segment: number, curved: boolean): Segment[] {
  const one = segments[segment];
  const from = segments[segment - 1]?.to;
  if (!one || !from || one.type === 'M' || one.type === 'Z') {
    throw new Error('Only what is drawn between two points is a curve or a line.');
  }
  const now = [...segments];
  now[segment] = curved
    ? { type: 'C', c1: between(from, one.to, 1 / 3), c2: between(from, one.to, 2 / 3), to: one.to }
    : { type: 'L', to: one.to };
  return now;
}

/** A smooth path through the places a pointer went, with those left out that hardly change it. */
export function smoothed(points: readonly Point[], slack: number): Segment[] {
  const kept = thinned(points, slack);
  const first = kept[0];
  if (!first) {
    return [];
  }
  const found: Segment[] = [{ type: 'M', to: first }];
  for (let i = 1; i < kept.length; i++) {
    const p0 = kept[i - 2] ?? present(kept[i - 1], 'kept[i - 1]');
    const p1 = present(kept[i - 1], 'kept[i - 1]');
    const p2 = present(kept[i], 'kept[i]');
    const p3 = kept[i + 1] ?? p2;
    found.push({
      type: 'C',
      c1: { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 },
      c2: { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 },
      to: p2,
    });
  }
  return found;
}
/* the points that are farther than slack from the line between those kept (Douglas and Peucker) */
function thinned(points: readonly Point[], slack: number): Point[] {
  if (points.length < 3) {
    return [...points];
  }
  const first = present(points[0], 'points[0]');
  const last = present(points.at(-1), 'points.at(-1)');
  const length = Math.hypot(last.x - first.x, last.y - first.y);
  let [far, at] = [0, 0];
  points.forEach((one, i) => {
    const away = length
      ? Math.abs((last.x - first.x) * (first.y - one.y) - (first.x - one.x) * (last.y - first.y)) / length
      : Math.hypot(one.x - first.x, one.y - first.y);
    if (away > far) {
      [far, at] = [away, i];
    }
  });
  return far <= slack || !at
    ? [first, last]
    : [...thinned(points.slice(0, at + 1), slack).slice(0, -1), ...thinned(points.slice(at), slack)];
}

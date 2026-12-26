/* The data of a path (the d of SVG): read as its commands, made absolute, moved and transformed, and worked on by its
   points. A path that is only moved keeps its commands as they were written, relative ones and all; what changes it
   otherwise writes it with the absolute commands M, L, C, Q, A and Z. */
import { IDENTITY, type Matrix, type Point, onto, said, times, turned } from './matrix';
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

export const plus = (a: Point, b: Point): Point => ({ x: a.x + b.x, y: a.y + b.y });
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

/* The routes of a connection line (spec 100, research R11), as plain functions of numbers: the path of a line from its
   two ends and the direction each leaves in, for the four routes; what is drawn at its begin and at its end; the
   middle of a route; and how far a place is from one. Nothing here knows a shape or a document: whoever draws a line
   says where its ends are. */
import { nth } from '../../../../core/platform/present';

/* the routes a line can take, and what can be drawn at an end of it */
export const ROUTES = ['straight', 'curve', 'angled', 'rounded'] as const;
export type RouteName = (typeof ROUTES)[number];
export const LINE_ENDS = ['none', 'arrow', 'open-arrow', 'triangle', 'dot', 'diamond', 'bar'] as const;
export type LineEnd = (typeof LINE_ENDS)[number];

/* a direction, as how far it goes right and down */
export type Vector = readonly [number, number];
/* An end of a line as it is routed: where it is, and the direction it leaves in where it is on an anchor point. A
   loose end leaves towards the other end. */
export interface RouteEnd {
  readonly x: number;
  readonly y: number;
  readonly leaves?: Vector | undefined;
}
/* where a line ends and the way it points there, away from the line, in degrees clockwise from the right */
export interface Tip {
  x: number;
  y: number;
  angle: number;
}
/* A line as it is routed: the path that is drawn, which is short of an end by what the mark there needs; the whole
   route as short lines from end to end, for a click, a frame and the middle; both ends with the way the line points
   there; and the middle, where the handle of a curve is. */
export interface Route {
  d: string;
  points: number[];
  begin: Tip;
  end: Tip;
  middle: [number, number];
}
/* what a route takes beside its ends: the bend of a curve, and how far the line is drawn short of each end */
export interface Routing {
  bend?: Vector | undefined;
  backBegin?: number | undefined;
  backEnd?: number | undefined;
}

/* how far an angled line goes in the direction of an end before it turns, and how round a corner is at most */
export const STUB = 16;
export const CORNER = 8;
/* how many short lines a curve is, for a click and a frame */
const PARTS = 24;

const round = (value: number): number => Math.round(value * 100) / 100 || 0;
const said = (...values: number[]): string => values.map(round).join(' ');
const angleOf = (dx: number, dy: number): number => round((Math.atan2(dy, dx) * 180) / Math.PI);

/* how long a line of points is */
const lengthOf = (points: readonly number[]): number => {
  let length = 0;
  for (let i = 0; i + 3 < points.length; i += 2) {
    length += Math.hypot(nth(points, i + 2) - nth(points, i), nth(points, i + 3) - nth(points, i + 1));
  }
  return length;
};
/* the place halfway along a line of points */
export function middleOf(points: readonly number[]): [number, number] {
  let left = lengthOf(points) / 2;
  for (let i = 0; i + 3 < points.length; i += 2) {
    const [x, y, dx, dy] = [
      nth(points, i),
      nth(points, i + 1),
      nth(points, i + 2) - nth(points, i),
      nth(points, i + 3) - nth(points, i + 1),
    ];
    const length = Math.hypot(dx, dy);
    if (left <= length) {
      return length ? [round(x + (dx * left) / length), round(y + (dy * left) / length)] : [x, y];
    }
    left -= length;
  }
  return [nth(points, 0), nth(points, 1)];
}
/* how far a place is from a line of points: from the nearest place of its nearest part */
export function distanceTo(points: readonly number[], x: number, y: number): number {
  let nearest = Math.hypot(x - nth(points, 0), y - nth(points, 1));
  for (let i = 0; i + 3 < points.length; i += 2) {
    const [fromX, fromY, dx, dy] = [
      nth(points, i),
      nth(points, i + 1),
      nth(points, i + 2) - nth(points, i),
      nth(points, i + 3) - nth(points, i + 1),
    ];
    const along = dx || dy ? Math.min(1, Math.max(0, ((x - fromX) * dx + (y - fromY) * dy) / (dx * dx + dy * dy))) : 0;
    nearest = Math.min(nearest, Math.hypot(x - fromX - dx * along, y - fromY - dy * along));
  }
  return nearest;
}

/* the ends of a line of points, each with the way its last part points; a line of no length points right at its end */
function tips(points: readonly number[]): [Tip, Tip] {
  const last = points.length - 2;
  const [bx, by] = [nth(points, 0) - nth(points, 2), nth(points, 1) - nth(points, 3)];
  const [ex, ey] = [nth(points, last) - nth(points, last - 2), nth(points, last + 1) - nth(points, last - 1)];
  return [
    { x: nth(points, 0), y: nth(points, 1), angle: bx || by ? angleOf(bx, by) : 180 },
    { x: nth(points, last), y: nth(points, last + 1), angle: ex || ey ? angleOf(ex, ey) : 0 },
  ];
}
/* a line of points whose first and last part are shorter by so much, and by half of the part at most */
function shortened(points: readonly number[], begin: number, end: number): number[] {
  const short = [...points];
  const last = points.length - 2;
  const cut = (at: number, towards: number, by: number): void => {
    const [dx, dy] = [nth(points, towards) - nth(points, at), nth(points, towards + 1) - nth(points, at + 1)];
    const length = Math.hypot(dx, dy);
    const far = Math.min(by, length / 2);
    if (!length || far <= 0) {
      return;
    }
    short[at] = nth(points, at) + (dx * far) / length;
    short[at + 1] = nth(points, at + 1) + (dy * far) / length;
  };
  cut(0, 2, begin);
  if (last === 2) {
    /* one part: both ends are cut from the whole of it */
    const [dx, dy] = [nth(points, 0) - nth(points, 2), nth(points, 1) - nth(points, 3)];
    const length = Math.hypot(dx, dy);
    const far = Math.min(end, length / 2);
    if (length && far > 0) {
      [short[2], short[3]] = [nth(points, 2) + (dx * far) / length, nth(points, 3) + (dy * far) / length];
    }
  } else {
    cut(last, last - 2, end);
  }
  return short;
}

/* the axis a direction is nearest to, as one step along it */
const axis = ([x, y]: Vector): Vector => (Math.abs(x) >= Math.abs(y) ? [Math.sign(x) || 1, 0] : [0, Math.sign(y) || 1]);
/* The corners between two places that a line leaves and comes to along an axis: at most two, so at most three parts.
   Two ends that face each other with room between them are joined by a step halfway; two that face away go around,
   with the part between them halfway; two that leave the same way pass the one that is further; and an end that
   leaves across the other is joined by one corner where that does not turn back, and by a step otherwise. */
function joined(a: Vector, leaves: Vector, b: Vector, comes: Vector): number[] {
  if (leaves[0] === 0) {
    /* a line that leaves up or down is one that leaves left or right with across and down taken for each other */
    const corners = joined([a[1], a[0]], [leaves[1], leaves[0]], [b[1], b[0]], [comes[1], comes[0]]);
    for (let i = 0; i < corners.length; i += 2) {
      [corners[i], corners[i + 1]] = [nth(corners, i + 1), nth(corners, i)];
    }
    return corners;
  }
  if (comes[0] !== 0) {
    if (comes[0] === leaves[0]) {
      const x = leaves[0] > 0 ? Math.max(a[0], b[0]) : Math.min(a[0], b[0]);
      return [x, a[1], x, b[1]];
    }
    if ((b[0] - a[0]) * leaves[0] >= 0) {
      const x = (a[0] + b[0]) / 2;
      return [x, a[1], x, b[1]];
    }
    const y = (a[1] + b[1]) / 2;
    return [a[0], y, b[0], y];
  }
  if ((b[0] - a[0]) * leaves[0] >= 0 && (a[1] - b[1]) * comes[1] >= 0) {
    return [b[0], a[1]];
  }
  return [a[0], b[1]];
}
/* The corners of a line at right angles, from end to end: each end leaves in its direction for a short stretch, and
   the two are joined by at most three parts. A loose end has no stretch, and leaves towards the other end along the
   longer way between them. A place that is no corner, on a line that goes on the same way, is left out. */
function corners(from: RouteEnd, to: RouteEnd): number[] {
  const leaves = axis(from.leaves ?? [to.x - from.x, to.y - from.y]);
  const comes = to.leaves
    ? axis(to.leaves)
    : from.leaves
      ? axis([from.x - to.x, from.y - to.y])
      : ([-leaves[0], -leaves[1]] as const);
  const a: Vector = from.leaves ? [from.x + leaves[0] * STUB, from.y + leaves[1] * STUB] : [from.x, from.y];
  const b: Vector = to.leaves ? [to.x + comes[0] * STUB, to.y + comes[1] * STUB] : [to.x, to.y];
  const all = [from.x, from.y, ...a, ...joined(a, leaves, b, comes), ...b, to.x, to.y];
  const kept = [nth(all, 0), nth(all, 1)];
  for (let i = 2; i < all.length; i += 2) {
    const [x, y] = [nth(all, i), nth(all, i + 1)];
    const at = kept.length - 2;
    if (x === kept[at] && y === kept[at + 1]) {
      continue;
    }
    if (at >= 2) {
      /* the place before lies on the way from the one before it to this one: it is no corner */
      const [px, py, qx, qy] = [
        nth(kept, at) - nth(kept, at - 2),
        nth(kept, at + 1) - nth(kept, at - 1),
        x - nth(kept, at),
        y - nth(kept, at + 1),
      ];
      if (px * qy === py * qx && px * qx + py * qy > 0) {
        kept.length = at;
      }
    }
    kept.push(x, y);
  }
  if (kept.length < 4) {
    kept.push(to.x, to.y);
  }
  return kept;
}
/* a line through corners with each corner rounded, by no more than half of the parts beside it: the path, and the
   line as short lines */
function rounded(points: readonly number[]): { d: string; points: number[] } {
  const last = points.length - 2;
  let d = `M${said(nth(points, 0), nth(points, 1))}`;
  const flat = [nth(points, 0), nth(points, 1)];
  for (let i = 2; i < last; i += 2) {
    const [x, y] = [nth(points, i), nth(points, i + 1)];
    const [px, py, qx, qy] = [
      nth(points, i - 2) - x,
      nth(points, i - 1) - y,
      nth(points, i + 2) - x,
      nth(points, i + 3) - y,
    ];
    const [before, after] = [Math.hypot(px, py), Math.hypot(qx, qy)];
    const by = Math.min(CORNER, before / 2, after / 2);
    const [ax, ay, bx, by2] = [
      x + (px * by) / before,
      y + (py * by) / before,
      x + (qx * by) / after,
      y + (qy * by) / after,
    ];
    d += `L${said(ax, ay)}Q${said(x, y, bx, by2)}`;
    flat.push(ax, ay);
    for (const t of [0.25, 0.5, 0.75]) {
      flat.push(
        (1 - t) ** 2 * ax + 2 * t * (1 - t) * x + t * t * bx,
        (1 - t) ** 2 * ay + 2 * t * (1 - t) * y + t * t * by2,
      );
    }
    flat.push(bx, by2);
  }
  flat.push(nth(points, last), nth(points, last + 1));
  return { d: `${d}L${said(nth(points, last), nth(points, last + 1))}`, points: flat };
}

/* a cubic Bézier curve as its four places */
type Cubic = readonly [number, number, number, number, number, number, number, number];
const onCubic = ([x0, y0, x1, y1, x2, y2, x3, y3]: Cubic, t: number): [number, number] => {
  const u = 1 - t;
  return [
    u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3,
    u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3,
  ];
};
/* the part of a cubic curve between two of its places, as a curve of its own */
function partOf(cubic: Cubic, from: number, to: number): Cubic {
  const split = (c: Cubic, t: number): [Cubic, Cubic] => {
    const mix = (a: number, b: number): number => a + (b - a) * t;
    const [ax, ay, bx, by, cx, cy] = [
      mix(c[0], c[2]),
      mix(c[1], c[3]),
      mix(c[2], c[4]),
      mix(c[3], c[5]),
      mix(c[4], c[6]),
      mix(c[5], c[7]),
    ];
    const [dx, dy, ex, ey] = [mix(ax, bx), mix(ay, by), mix(bx, cx), mix(by, cy)];
    const [fx, fy] = [mix(dx, ex), mix(dy, ey)];
    return [
      [c[0], c[1], ax, ay, dx, dy, fx, fy],
      [fx, fy, ex, ey, cx, cy, c[6], c[7]],
    ];
  };
  const upTo = to < 1 ? split(cubic, to)[0] : cubic;
  return from > 0 ? split(upTo, from / to)[1] : upTo;
}
/* how far along a curve, from one of its ends, it is so far from that end, and no further than two fifths of it */
function along(cubic: Cubic, far: number, fromEnd: boolean): number {
  if (far <= 0) {
    return 0;
  }
  const [ex, ey] = fromEnd ? [cubic[6], cubic[7]] : [cubic[0], cubic[1]];
  const off = (t: number): number => {
    const [x, y] = onCubic(cubic, fromEnd ? 1 - t : t);
    return Math.hypot(x - ex, y - ey);
  };
  if (off(0.4) <= far) {
    return 0.4;
  }
  let [low, high] = [0, 0.4];
  for (let step = 0; step < 24; step++) {
    const middle = (low + high) / 2;
    if (off(middle) < far) {
      low = middle;
    } else {
      high = middle;
    }
  }
  return high;
}
/* One cubic curve between two ends: the handle of an end that is on an anchor point lies in the direction it leaves
   in, further with ends that are further apart, and the handle of a loose end lies towards the other end, so a curve
   between two loose ends is straight. A bend moves both handles so that the middle of the curve is where the bend
   says, counted from the middle between the ends. */
function curved(from: RouteEnd, to: RouteEnd, routing: Routing): Route {
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  const far = Math.min(150, Math.max(20, Math.hypot(dx, dy) * 0.4));
  const unit = ([x, y]: Vector): Vector => {
    const length = Math.hypot(x, y) || 1;
    return [x / length, y / length];
  };
  const handle = (end: RouteEnd, tx: number, ty: number): [number, number] => {
    if (!end.leaves) {
      return [end.x + tx * 0.4, end.y + ty * 0.4];
    }
    const [x, y] = unit(end.leaves);
    return [end.x + x * far, end.y + y * far];
  };
  let [ax, ay] = handle(from, dx, dy);
  let [bx, by] = handle(to, -dx, -dy);
  if (routing.bend) {
    const [mx, my] = onCubic([from.x, from.y, ax, ay, bx, by, to.x, to.y], 0.5);
    const [ox, oy] = [(from.x + to.x) / 2 + routing.bend[0] - mx, (from.y + to.y) / 2 + routing.bend[1] - my];
    [ax, ay, bx, by] = [ax + (ox * 4) / 3, ay + (oy * 4) / 3, bx + (ox * 4) / 3, by + (oy * 4) / 3];
  }
  const cubic: Cubic = [from.x, from.y, ax, ay, bx, by, to.x, to.y];
  const points: number[] = [];
  for (let part = 0; part <= PARTS; part++) {
    points.push(...onCubic(cubic, part / PARTS));
  }
  [points[0], points[1]] = [from.x, from.y];
  [points[PARTS * 2], points[PARTS * 2 + 1]] = [to.x, to.y];
  const [begin, end] = [along(cubic, routing.backBegin ?? 0, false), along(cubic, routing.backEnd ?? 0, true)];
  const drawn = partOf(cubic, begin, 1 - end);
  /* an end points the way from where the line is drawn to, or from a little before the end, to the end */
  const [fx, fy] = onCubic(cubic, Math.max(begin, 0.02));
  const [tx, ty] = onCubic(cubic, 1 - Math.max(end, 0.02));
  const [mx, my] = onCubic(cubic, 0.5);
  return {
    d: `M${said(drawn[0], drawn[1])}C${said(...drawn.slice(2))}`,
    points,
    begin: { x: from.x, y: from.y, angle: from.x - fx || from.y - fy ? angleOf(from.x - fx, from.y - fy) : 180 },
    end: { x: to.x, y: to.y, angle: to.x - tx || to.y - ty ? angleOf(to.x - tx, to.y - ty) : 0 },
    middle: [round(mx), round(my)],
  };
}

/* The route of a line between two ends: straight; a curve; angled, at right angles; or rounded, at right angles with
   round corners. It does not go around what lies between the ends. */
export function routed(route: RouteName, from: RouteEnd, to: RouteEnd, routing: Routing = {}): Route {
  if (route === 'curve') {
    return curved(from, to, routing);
  }
  const whole = route === 'straight' ? [from.x, from.y, to.x, to.y] : corners(from, to);
  const [begin, end] = tips(whole);
  const short = shortened(whole, routing.backBegin ?? 0, routing.backEnd ?? 0);
  if (route === 'rounded') {
    return { d: rounded(short).d, points: rounded(whole).points, begin, end, middle: middleOf(whole) };
  }
  let d = `M${said(nth(short, 0), nth(short, 1))}`;
  for (let i = 2; i < short.length; i += 2) {
    d += `L${said(nth(short, i), nth(short, i + 1))}`;
  }
  return { d, points: whole, begin, end, middle: middleOf(whole) };
}

/* What is drawn at an end of a line: a path with its point where the end is, lying back along a line that comes from
   the left; whether it is filled with the colour of the line; and how far the line is drawn short of the end, so
   that it does not show within a mark that is closed. It is larger with a thicker line. */
export interface Mark {
  d: string;
  filled: boolean;
  back: number;
}
/* The mark at an end of a line, of a type and size, or nothing for none. */
export function markOf(type: LineEnd, size: number): Mark | undefined {
  const [long, wide] = [6 + 3 * size, 3 + 1.5 * size];
  switch (type) {
    case 'none':
      return undefined;
    case 'arrow':
      return { d: `M0 0L${said(-long, -wide)}L${said(-long, wide)}Z`, filled: true, back: long };
    case 'open-arrow':
      return { d: `M${said(-long, -wide)}L0 0L${said(-long, wide)}`, filled: false, back: 0 };
    case 'triangle':
      return { d: `M0 0L${said(-long, -wide)}L${said(-long, wide)}Z`, filled: false, back: long };
    case 'dot': {
      const r = wide * 0.8;
      return { d: `M0 0A${said(r, r)} 0 1 0 ${said(-2 * r)} 0A${said(r, r)} 0 1 0 0 0Z`, filled: true, back: r };
    }
    case 'diamond':
      return {
        d: `M0 0L${said(-long * 0.8, -wide)}L${said(-long * 1.6)} 0L${said(-long * 0.8, wide)}Z`,
        filled: false,
        back: long * 1.6,
      };
    case 'bar':
      return { d: `M0 ${said(-wide)}L0 ${said(wide)}`, filled: false, back: 0 };
  }
}

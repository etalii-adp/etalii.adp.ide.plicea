/* The three pictures the point cloud turns through: data silos, one structure, and a handshake under a rising sun. Each
   is a list of strokes in a box of -1.6..1.6 by -1..1; a stroke is [x1, y1, x2, y2, weight], and the weight says how densely it is
   dotted. */

import { nth } from '../../../platform/present';
export type Stroke = [x1: number, y1: number, x2: number, y2: number, weight: number];

const stroke = (strokes: Stroke[], x1: number, y1: number, x2: number, y2: number, w = 1): void => {
  strokes.push([x1, y1, x2, y2, w]);
};
const frame = (strokes: Stroke[], cx: number, cy: number, w: number, h: number, wt = 1): void => {
  const l = cx - w / 2;
  const r = cx + w / 2;
  const t = cy - h / 2;
  const b = cy + h / 2;
  stroke(strokes, l, t, r, t, wt);
  stroke(strokes, r, t, r, b, wt);
  stroke(strokes, r, b, l, b, wt);
  stroke(strokes, l, b, l, t, wt);
};
const arc = (
  strokes: Stroke[],
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  from: number,
  to: number,
  n = 14,
  wt = 1,
): void => {
  for (let i = 0; i < n; i++) {
    const p = from + ((to - from) * i) / n;
    const q = from + ((to - from) * (i + 1)) / n;
    stroke(strokes, cx + rx * Math.cos(p), cy + ry * Math.sin(p), cx + rx * Math.cos(q), cy + ry * Math.sin(q), wt);
  }
};
type Point = [x: number, y: number];
const line = (strokes: Stroke[], points: Point[], wt = 1): void => {
  for (let i = 1; i < points.length; i++) {
    stroke(strokes, nth(points, i - 1)[0], nth(points, i - 1)[1], nth(points, i)[0], nth(points, i)[1], wt);
  }
};

/* Chaos: data silos of every size, joined only by point-to-point links that cross, and some that break off. */
export function shapeSilos(): Stroke[] {
  const strokes: Stroke[] = [];
  const silo = (cx: number, cy: number, rx: number, h: number): [x: number, y: number, r: number] => {
    const ry = rx * 0.32;
    const top = cy - h / 2;
    const bottom = cy + h / 2;
    arc(strokes, cx, top, rx, ry, 0, Math.PI * 2, 18, 1.1);
    arc(strokes, cx, bottom, rx, ry, 0, Math.PI, 10, 1.1);
    arc(strokes, cx, cy, rx, ry, 0, Math.PI, 10, 0.6);
    stroke(strokes, cx - rx, top, cx - rx, bottom);
    stroke(strokes, cx + rx, top, cx + rx, bottom);
    return [cx, cy, rx];
  };
  const silos = [
    silo(-1.22, -0.42, 0.24, 0.5),
    silo(-0.48, 0.38, 0.32, 0.72),
    silo(0.18, -0.58, 0.18, 0.4),
    silo(0.82, 0.12, 0.38, 0.86),
    silo(1.38, -0.62, 0.14, 0.32),
    silo(-1.3, 0.62, 0.16, 0.34),
    silo(0.42, 0.78, 0.13, 0.26),
  ];
  /* a link leaves one silo's side and enters another's, dashed; a broken one has a gap in the middle */
  const link = (i: number, j: number, broken = false): void => {
    const [x1, y1, r1] = nth(silos, i);
    const [x2, y2, r2] = nth(silos, j);
    const d = Math.hypot(x2 - x1, y2 - y1);
    const ux = (x2 - x1) / d;
    const uy = (y2 - y1) / d;
    const a = r1 + 0.05;
    const b = d - r2 - 0.05;
    const n = Math.max(3, Math.round((b - a) / 0.09));
    for (let k = 0; k < n; k++) {
      if (broken && k > n * 0.45 && k < n * 0.62) {
        continue;
      }
      const t0 = a + ((b - a) * k) / n;
      const t1 = t0 + ((b - a) / n) * 0.55;
      stroke(strokes, x1 + ux * t0, y1 + uy * t0, x1 + ux * t1, y1 + uy * t1, 0.6);
    }
  };
  link(0, 2);
  link(2, 4);
  link(0, 1);
  link(1, 3, true);
  link(3, 4);
  link(5, 1);
  link(1, 6);
  link(2, 3, true);
  link(0, 3);
  return strokes;
}

/* Structure: one consistent hierarchy, every part the same shape and in its place. */
export function shapeStructure(): Stroke[] {
  const strokes: Stroke[] = [];
  frame(strokes, 0, -0.8, 2.9, 0.2, 1.2);
  stroke(strokes, -0.9, -0.8, 0.9, -0.8, 0.5);
  const columns = [-1.2, -0.4, 0.4, 1.2];
  for (const x of columns) {
    stroke(strokes, x, -0.7, x, -0.5, 0.8);
    for (let j = 0; j < 4; j++) {
      const y = -0.36 + j * 0.37;
      frame(strokes, x, y, 0.62, 0.24);
      stroke(strokes, x - 0.18, y, x + 0.18, y, 0.55);
      if (j < 3) {
        stroke(strokes, x, y + 0.12, x, y + 0.25, 0.7);
      }
    }
  }
  for (const y of [-0.36 + 0.37, -0.36 + 0.37 * 2]) {
    for (const x of columns.slice(0, 3)) {
      stroke(strokes, x + 0.31, y, x + 0.49, y, 0.5);
    }
  }
  return strokes;
}

/* Insight: a handshake between a person and a machine, under a rising sun. The person's hand is one smooth outline and
   flowing lines run into it; the machine's is four straight-edged fingers, and circuit traces run into it. */
export function shapeHandshake(): Stroke[] {
  const strokes: Stroke[] = [];
  const oy = 0.5;
  const put = (points: Point[], wt: number, place: (point: Point) => Point): void => {
    line(
      strokes,
      points.map(place).map(([x, y]): Point => [x, y + oy]),
      wt,
    );
  };
  /* the clasp is drawn larger than the lines that run into it */
  const hand = (points: Point[], wt = 1.3): void => {
    put(points, wt, ([x, y]) => [x * 1.45, y * 1.45]);
  };
  const out = (x: number): number => Math.sign(x) * (0.58 + (Math.abs(x) - 0.36) * 0.85);
  const wire = (points: Point[]): void => {
    put(points, 0.9, ([x, y]) => [out(x), y * 1.35]);
  };
  const dot = (x: number, y: number): void => {
    arc(strokes, out(x), y * 1.35 + oy, 0.04, 0.04, 0, Math.PI * 2, 10, 1.3);
  };
  const bend = (p0: Point, p1: Point, p2: Point, n = 8): Point[] =>
    Array.from({ length: n + 1 }, (_, i): Point => {
      const t = i / n;
      return [
        (1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * p1[0] + t * t * p2[0],
        (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * p1[1] + t * t * p2[1],
      ];
    });
  const round = (cx: number, cy: number, r: number, from: number, to: number, n = 6): Point[] =>
    Array.from({ length: n + 1 }, (_, i): Point => {
      const a = from + ((to - from) * i) / n;
      return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
    });
  /* the sun on its horizon, well above the clasp */
  const hy = -0.3;
  stroke(strokes, -1.55, hy, -0.46, hy, 0.8);
  stroke(strokes, 0.46, hy, 1.55, hy, 0.8);
  arc(strokes, 0, hy, 0.33, 0.33, Math.PI, Math.PI * 2, 18, 1.1);
  for (let i = 0; i <= 6; i++) {
    const a = Math.PI + (Math.PI * (i + 0.5)) / 7;
    const far = 0.58 + (i % 2 ? 0 : 0.08);
    stroke(strokes, Math.cos(a) * 0.44, hy + Math.sin(a) * 0.44, Math.cos(a) * far, hy + Math.sin(a) * far, 0.7);
  }
  /* the person's hand, from the left: the thumb hooked over the top, three knuckles below */
  hand([
    [-0.36, -0.22],
    [-0.12, -0.22],
    ...bend([-0.12, -0.22], [-0.04, -0.2], [0.04, -0.1]).slice(1),
    ...round(0, -0.06, 0.057, -Math.PI / 4, Math.PI * 0.75).slice(1),
    ...bend([-0.04, -0.02], [-0.08, -0.06], [-0.1, -0.08]).slice(1),
    [-0.3, 0.12],
  ]);
  for (let i = 0; i < 3; i++) {
    hand(round(-0.275 + i * 0.062, 0.145 + i * 0.062, 0.044, Math.PI * 1.25, Math.PI * 0.25));
  }
  /* the machine's hand, from the right: four fingers laid over the person's */
  const u = Math.SQRT1_2;
  for (let i = 0; i < 4; i++) {
    const cx = 0.25 - i * 0.085;
    const cy = 0.02 + i * 0.085;
    const a = 0.12;
    const b = 0.034;
    hand([
      [cx - a * u + b * u, cy - a * u - b * u],
      [cx + a * u + b * u, cy + a * u - b * u],
      [cx + a * u - b * u, cy + a * u + b * u],
      [cx - a * u - b * u, cy - a * u + b * u],
      [cx - a * u + b * u, cy - a * u - b * u],
    ]);
  }
  hand([
    [0.06, -0.22],
    [0.36, -0.22],
  ]);
  /* what each side brings: flowing lines from the person, circuit traces from the machine */
  const flow = (x0: number, y0: number, x1: number, y1: number): void => {
    wire(
      Array.from({ length: 15 }, (_, i): Point => {
        const t = i / 14;
        const e = t * t * (3 - 2 * t);
        return [x0 + (x1 - x0) * t, y0 + (y1 - y0) * e + Math.sin(t * Math.PI * 2) * 0.03];
      }),
    );
    dot(x1 - 0.045, y1);
  };
  flow(-0.4, -0.22, -1.46, -0.16);
  flow(-0.42, -0.08, -1.12, -0.03);
  flow(-0.44, 0.06, -1.4, 0.12);
  flow(-0.42, 0.2, -1.05, 0.3);
  const trace = (points: Point[]): void => {
    wire(points);
    const end = nth(points, points.length - 1);
    dot(end[0] + 0.045, end[1]);
  };
  trace([
    [0.4, -0.22],
    [0.78, -0.22],
    [0.88, -0.12],
    [1.42, -0.12],
  ]);
  trace([
    [0.5, -0.22],
    [0.6, -0.32],
    [1.0, -0.32],
  ]);
  trace([
    [0.5, 0],
    [1.14, 0],
  ]);
  trace([
    [0.5, 0.12],
    [0.98, 0.12],
    [1.08, 0.22],
    [1.4, 0.22],
  ]);
  trace([
    [0.36, 0.26],
    [0.72, 0.26],
    [0.8, 0.34],
    [1.0, 0.34],
  ]);
  return strokes;
}

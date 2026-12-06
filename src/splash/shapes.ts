/* The four pictures the point cloud can be read as: text, a diagram, a hierarchy and knowledge. Each is a list of
   strokes in a box of -1.6..1.6 by -1..1; a stroke is [x1, y1, x2, y2, weight], and the weight says how densely it is
   dotted. */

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
const ring = (strokes: Stroke[], cx: number, cy: number, r: number, wt = 1): void => {
  const n = 14;
  for (let i = 0; i < n; i++) {
    const p = (i / n) * Math.PI * 2;
    const q = ((i + 1) / n) * Math.PI * 2;
    stroke(strokes, cx + r * Math.cos(p), cy + r * Math.sin(p), cx + r * Math.cos(q), cy + r * Math.sin(q), wt);
  }
};
const arrow = (strokes: Stroke[], x1: number, y1: number, x2: number, y2: number): void => {
  stroke(strokes, x1, y1, x2, y2, 0.8);
  const d = Math.atan2(y2 - y1, x2 - x1);
  for (const s of [-0.45, 0.45]) stroke(strokes, x2, y2, x2 - 0.09 * Math.cos(d + s), y2 - 0.09 * Math.sin(d + s), 1.2);
};

/* Text: lines of code, as indentation and the lengths of their words. */
export function shapeText(): Stroke[] {
  const strokes: Stroke[] = [];
  const rows: ([indent: number, words: number[]] | null)[] = [
    [0, [0.42, 0.3, 0.12]],
    [1, [0.24, 0.5, 0.2]],
    [1, [0.3, 0.18, 0.62]],
    [2, [0.5, 0.26]],
    [2, [0.2, 0.36, 0.3, 0.2]],
    [2, [0.44, 0.12]],
    [1, [0.14]],
    [0, [0.1]],
    null,
    [0, [0.34, 0.56, 0.12]],
    [1, [0.3, 0.3, 0.46]],
    [2, [0.62, 0.2]],
    [1, [0.26, 0.4]],
    [0, [0.1]],
  ];
  rows.forEach((row, i) => {
    if (!row) return;
    const y = -0.91 + i * 0.14;
    let x = -1.5 + row[0] * 0.27;
    for (const len of row[1]) {
      stroke(strokes, x, y - 0.011, x + len, y - 0.011);
      stroke(strokes, x, y + 0.011, x + len, y + 0.011);
      x += len + 0.075;
    }
  });
  return strokes;
}

/* Diagram: parts, and the flows between them. */
export function shapeDiagram(): Stroke[] {
  const strokes: Stroke[] = [];
  const W = 0.58;
  const H = 0.32;
  const B: [number, number][] = [
    [-1.28, 0],
    [-0.42, -0.56],
    [-0.42, 0.56],
    [0.44, 0],
    [1.28, -0.56],
    [1.28, 0.56],
  ];
  B.forEach(([x, y]) => {
    frame(strokes, x, y, W, H);
    stroke(strokes, x - 0.17, y - 0.03, x + 0.17, y - 0.03, 0.7);
    stroke(strokes, x - 0.17, y + 0.06, x + 0.05, y + 0.06, 0.5);
  });
  const flows: [number, number][] = [
    [0, 1],
    [0, 2],
    [1, 3],
    [2, 3],
    [3, 4],
    [3, 5],
  ];
  for (const [i, j] of flows) arrow(strokes, B[i][0] + W / 2, B[i][1], B[j][0] - W / 2 - 0.02, B[j][1]);
  return strokes;
}

/* Hierarchy: the whole at the top, the detail below. */
export function shapeHierarchy(): Stroke[] {
  type Box = [x: number, y: number, h: number];
  const strokes: Stroke[] = [];
  const node = (x: number, y: number, w: number, h: number): Box => {
    frame(strokes, x, y, w, h);
    stroke(strokes, x - w * 0.28, y, x + w * 0.28, y, 0.6);
    return [x, y, h];
  };
  const link = (p: Box, kids: Box[]): void => {
    const first = kids[0];
    const last = kids[kids.length - 1];
    const my = (p[1] + p[2] / 2 + first[1] - first[2] / 2) / 2;
    stroke(strokes, p[0], p[1] + p[2] / 2, p[0], my, 0.8);
    stroke(strokes, Math.min(p[0], first[0]), my, Math.max(p[0], last[0]), my, 0.8);
    kids.forEach(child => stroke(strokes, child[0], my, child[0], child[1] - child[2] / 2, 0.8));
  };
  const root = node(0, -0.82, 0.56, 0.2);
  const l1 = [-1.05, 0, 1.05].map(x => node(x, -0.3, 0.46, 0.18));
  link(root, l1);
  const l2 = [
    [-1.33, -0.77],
    [-0.3, 0.3],
    [0.77, 1.33],
  ].map(xs => xs.map(x => node(x, 0.24, 0.38, 0.16)));
  l1.forEach((p, i) => link(p, l2[i]));
  link(
    l2[0][1],
    [-0.92, -0.62].map(x => node(x, 0.8, 0.24, 0.14)),
  );
  link(
    l2[1][1],
    [0.15, 0.45].map(x => node(x, 0.8, 0.24, 0.14)),
  );
  link(
    l2[2][1],
    [1.18, 1.48].map(x => node(x, 0.8, 0.24, 0.14)),
  );
  return strokes;
}

/* Knowledge: things, and what connects them, for people and AI to reason over. */
export function shapeKnowledge(): Stroke[] {
  const strokes: Stroke[] = [];
  const N: [x: number, y: number, r: number][] = [
    [0, 0, 0.17],
    [-0.95, -0.56, 0.1],
    [-1.32, 0.14, 0.08],
    [-0.72, 0.6, 0.11],
    [-0.1, -0.76, 0.09],
    [0.56, -0.6, 0.12],
    [1.16, -0.3, 0.08],
    [1.36, 0.42, 0.1],
    [0.66, 0.56, 0.1],
    [0.05, 0.8, 0.07],
    [-0.47, -0.16, 0.07],
    [0.52, 0.04, 0.07],
  ];
  N.forEach(([x, y, r], i) => {
    ring(strokes, x, y, r, 1.3);
    if (!i) ring(strokes, x, y, r * 0.5, 1);
  });
  const links: [number, number][] = [
    [0, 10],
    [0, 11],
    [0, 4],
    [0, 9],
    [0, 3],
    [0, 8],
    [10, 1],
    [1, 2],
    [2, 3],
    [1, 4],
    [4, 5],
    [11, 5],
    [5, 6],
    [6, 7],
    [7, 8],
    [11, 7],
    [8, 9],
  ];
  for (const [i, j] of links) {
    const [x1, y1, r1] = N[i];
    const [x2, y2, r2] = N[j];
    const d = Math.hypot(x2 - x1, y2 - y1);
    const ux = (x2 - x1) / d;
    const uy = (y2 - y1) / d;
    stroke(strokes, x1 + ux * r1, y1 + uy * r1, x2 - ux * r2, y2 - uy * r2, 0.75);
  }
  return strokes;
}

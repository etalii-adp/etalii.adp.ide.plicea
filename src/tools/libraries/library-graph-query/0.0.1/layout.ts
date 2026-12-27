/* Where the nodes of a graph stand when they are drawn. Three ways: in layers, each node under what leads to it; in
   rings around what leads to everything else; and as a web, where what is related pulls together and everything else
   pushes apart. Each gives the same places for the same graph, every time. */
import type { GraphLayout } from './graph';
import { nth } from '../../../../core/platform/present';

export interface Placed {
  at: Map<string, { x: number; y: number }>;
  width: number;
  height: number;
}
type Edges = ReadonlyArray<readonly [from: string, to: string]>;

/* how far the nodes of a row and the rows are apart, the rings, and what is kept free around the graph */
const SPACE = { column: 128, row: 104, ring: 132, margin: 64 } as const;

/* The layer of each node: one under the lowest of what leads to it. A node that leads to itself in the end is left
   where that is found out. */
function layersOf(ids: readonly string[], edges: Edges): Map<string, number> {
  const known = new Map<string, number>();
  const layer = (id: string, seen: readonly string[]): number => {
    const before = known.get(id);
    if (before !== undefined) {
      return before;
    }
    if (seen.includes(id)) {
      return 0;
    }
    const from = edges.filter(edge => edge[1] === id && edge[0] !== id).map(edge => edge[0]);
    const at = from.length ? Math.max(...from.map(other => layer(other, [...seen, id]))) + 1 : 0;
    known.set(id, at);
    return at;
  };
  for (const id of ids) {
    layer(id, []);
  }
  return known;
}

function layers(ids: readonly string[], edges: Edges): Map<string, { x: number; y: number }> {
  const layer = layersOf(ids, edges);
  const rows: string[][] = [];
  for (const id of ids) {
    (rows[layer.get(id) ?? 0] ??= []).push(id);
  }
  const at = new Map<string, { x: number; y: number }>();
  rows.forEach((row, y) => {
    /* a node stands under the middle of what leads to it, as far as its row has room there */
    const wish = (id: string): number => {
      const from = edges.filter(edge => edge[1] === id).flatMap(edge => at.get(edge[0])?.x ?? []);
      return from.length ? from.reduce((sum, x) => sum + x, 0) / from.length : 0;
    };
    const sorted = y ? [...row].sort((a, b) => wish(a) - wish(b)) : row;
    let next = -Infinity;
    const xs = sorted.map((id, i) => {
      const x = Math.max(next, y ? wish(id) : i * SPACE.column);
      next = x + SPACE.column;
      return x;
    });
    /* the row as a whole is where its nodes wish to be on average */
    const shift = y ? sorted.reduce((sum, id, i) => sum + wish(id) - nth(xs, i), 0) / sorted.length : 0;
    sorted.forEach((id, i) => at.set(id, { x: nth(xs, i) + shift, y: y * SPACE.row }));
  });
  return at;
}

function rings(ids: readonly string[], edges: Edges): Map<string, { x: number; y: number }> {
  /* every node hangs under the first node that leads to it, and what nothing leads to hangs under the middle */
  const children = new Map<string, string[]>();
  const hung = new Set<string>();
  const layer = layersOf(ids, edges);
  const roots = ids.filter(id => !layer.get(id));
  const queue = [...roots];
  for (const id of roots) {
    hung.add(id);
  }
  for (const id of queue) {
    for (const [from, to] of edges) {
      if (from === id && !hung.has(to)) {
        hung.add(to);
        children.set(id, [...(children.get(id) ?? []), to]);
        queue.push(to);
      }
    }
  }
  const rest = ids.filter(id => !hung.has(id));
  const leaves = (id: string): number => (children.get(id) ?? []).reduce((sum, child) => sum + leaves(child), 0) || 1;
  const at = new Map<string, { x: number; y: number }>();
  const top = [...roots, ...rest];
  const alone = top.length === 1;
  /* each node gets the part of the circle its leaves need, and stands in the middle of that part */
  const put = (id: string, from: number, to: number, ring: number): void => {
    const angle = (from + to) / 2;
    at.set(id, { x: Math.cos(angle) * ring * SPACE.ring, y: Math.sin(angle) * ring * SPACE.ring });
    let start = from;
    for (const child of children.get(id) ?? []) {
      const part = ((to - from) * leaves(child)) / leaves(id);
      put(child, start, start + part, ring + 1);
      start += part;
    }
  };
  const all = top.reduce((sum, id) => sum + leaves(id), 0);
  let start = -Math.PI / 2;
  for (const id of top) {
    const part = (2 * Math.PI * leaves(id)) / all;
    put(id, start, start + part, alone ? 0 : 1);
    start += part;
  }
  return at;
}

function web(ids: readonly string[], edges: Edges): Map<string, { x: number; y: number }> {
  const count = ids.length;
  const index = new Map(ids.map((id, i) => [id, i]));
  /* they start on a circle, in the order they come in */
  const radius = Math.max(120, count * 22);
  const xs = ids.map((_, i) => Math.cos((2 * Math.PI * i) / count) * radius);
  const ys = ids.map((_, i) => Math.sin((2 * Math.PI * i) / count) * radius);
  const pairs = edges.flatMap(([from, to]) => {
    const a = index.get(from);
    const b = index.get(to);
    return a === undefined || b === undefined || a === b ? [] : [[a, b] as const];
  });
  const ideal = 100;
  /* what pulls everything to the middle, so that the parts that are not related stay near each other: the more nodes
     push, the more it pulls */
  const inward = 0.3 * Math.sqrt(count);
  for (let step = 0; step < 400; step++) {
    const most = 36 * (1 - step / 400) + 0.5;
    const dx = new Array<number>(count).fill(0);
    const dy = new Array<number>(count).fill(0);
    for (let a = 0; a < count; a++) {
      for (let b = a + 1; b < count; b++) {
        const x = nth(xs, a) - nth(xs, b) || 0.01;
        const y = nth(ys, a) - nth(ys, b) || 0.01;
        const far = Math.max(1, Math.hypot(x, y));
        const push = (ideal * ideal) / far;
        dx[a] = nth(dx, a) + (x / far) * push;
        dy[a] = nth(dy, a) + (y / far) * push;
        dx[b] = nth(dx, b) - (x / far) * push;
        dy[b] = nth(dy, b) - (y / far) * push;
      }
    }
    for (const [a, b] of pairs) {
      const x = nth(xs, a) - nth(xs, b);
      const y = nth(ys, a) - nth(ys, b);
      const far = Math.max(1, Math.hypot(x, y));
      const pull = (far * far) / ideal;
      dx[a] = nth(dx, a) - (x / far) * pull;
      dy[a] = nth(dy, a) - (y / far) * pull;
      dx[b] = nth(dx, b) + (x / far) * pull;
      dy[b] = nth(dy, b) + (y / far) * pull;
    }
    for (let i = 0; i < count; i++) {
      dx[i] = nth(dx, i) - nth(xs, i) * inward;
      dy[i] = nth(dy, i) - nth(ys, i) * inward;
      const far = Math.max(1, Math.hypot(nth(dx, i), nth(dy, i)));
      xs[i] = nth(xs, i) + (nth(dx, i) / far) * Math.min(far, most);
      ys[i] = nth(ys, i) + (nth(dy, i) / far) * Math.min(far, most);
    }
  }
  return new Map(ids.map((id, i) => [id, { x: nth(xs, i), y: nth(ys, i) }]));
}

const WAYS = { layers, rings, web } as const;
/* what was laid out last, by what it was made of: a graph is drawn many times and laid out once */
const kept = new Map<string, Map<string, { x: number; y: number }>>();

/* The places of the nodes of a graph, on a plane that is large enough for them: moved is where a person put some of
   them. */
export function place(
  ids: readonly string[],
  edges: Edges,
  how: GraphLayout,
  moved: Readonly<Record<string, { x: number; y: number }>> = {},
): Placed {
  const key = `${how}\n${ids.join(' ')}\n${edges.map(edge => edge.join('>')).join(' ')}`;
  let laid = kept.get(key);
  if (!laid) {
    laid = WAYS[how](ids, edges);
    if (kept.size > 40) {
      kept.clear();
    }
    kept.set(key, laid);
  }
  const raw = ids.map(id => laid.get(id) ?? { x: 0, y: 0 });
  if (!raw.length) {
    return { at: new Map(), width: 0, height: 0 };
  }
  const left = Math.min(...raw.map(point => point.x)) - SPACE.margin;
  const top = Math.min(...raw.map(point => point.y)) - SPACE.margin;
  const at = new Map(
    ids.map((id, i) => [id, moved[id] ?? { x: Math.round(nth(raw, i).x - left), y: Math.round(nth(raw, i).y - top) }]),
  );
  const points = [...at.values()];
  return {
    at,
    width: Math.max(0, ...points.map(point => point.x)) + SPACE.margin,
    height: Math.max(0, ...points.map(point => point.y)) + SPACE.margin,
  };
}

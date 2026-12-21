/* How a Sankey diagram is laid out, as the standalone host lays it out (its SankeyLayout): nothing in the document is a
   position, so every bar and band is worked out from the flows and their values. Nothing here draws.

   - Only what is drawn takes part: a node with an id that no node before it has, and a flow whose id no entry before
     it has and whose two ends are such nodes and not the same one. Nodes take their ids before flows.
   - A flow carries its value, a missing or negative one counting as 0. A node's value is the larger of what flows into
     it and what flows out of it.
   - A node that states a column (counted from 1) is in it. Every other node is one column to the right of the furthest
     node that flows into it, over the flows that close no loop, found by a walk in the order of the document that
     leaves out each flow reaching a node still on the walk; a node nothing flows into is in the first column.
   - The order within a column is the order of the nodes in the document, top to bottom.
   - One scale for every bar and band: the column whose values add up highest fills 560 times the diagram's thickness.
     A bar is at least 6 tall and 24 wide, a band at least 1 thick; bars in a column are at least 36 apart, and columns
     280 apart, left edge to left edge.
   - The bands at a bar are stacked edge to edge, in the order of the middles of the nodes at their other ends.
   - 24 passes, each weaker than the one before, move each node towards where its bands would run level, right to left
     and then left to right, keeping each column in its order and never closer than the gap. */
import type { DeepReadonly } from '../../../../../core/client/common/tool/kit';
import type { SankeyDocument, SankeyFlow, SankeyNode } from '../document';
import { present } from '../../../../../core/platform/present';

type Read = DeepReadonly<SankeyDocument>;
type Node = DeepReadonly<SankeyNode>;
type Flow = DeepReadonly<SankeyFlow>;

export const GEOMETRY = {
  /* a bar's width, the distance between the left edges of two columns, and the least room between two bars */
  width: 24,
  pitch: 280,
  gap: 36,
  /* how tall the fullest column is, at a thickness of 1 */
  base: 560,
  /* the least a bar and a band are drawn, so that one without a value still shows and can be picked */
  least: 6,
  thinnest: 1,
  /* the room left of the first column for its labels, right of the last for its, and above and below */
  left: 170,
  right: 190,
  top: 40,
  bottom: 48,
} as const;
const PASSES = 24;

/* a bar as it is drawn, on the plane */
export interface Bar {
  /* its place among the nodes of the document */
  at: number;
  id: string;
  column: number;
  value: number;
  x: number;
  y: number;
  height: number;
}
/* a band as it is drawn: where its middle leaves its source and reaches its target, and how thick it is */
export interface Band {
  at: number;
  id: string;
  value: number;
  thickness: number;
  from: Bar;
  to: Bar;
  y0: number;
  y1: number;
  /* true where it runs back to a column at or before its source's */
  backward: boolean;
  d: string;
  /* where its label goes: the middle of the band */
  middle: { x: number; y: number };
}
export interface Laid {
  bars: Bar[];
  bands: Band[];
  /* the bar of a node and the band of a flow, by their places in the document */
  byNode: Map<number, Bar>;
  byFlow: Map<number, Band>;
  /* the places of the nodes of each column, top to bottom */
  columns: number[][];
  width: number;
  height: number;
}

/* a flow's value as it is drawn: what it states, and 0 where it states nothing or less */
export const valueOf = (flow: Flow): number =>
  typeof flow.value === 'number' && Number.isFinite(flow.value) ? Math.max(0, flow.value) : 0;
/* how thick the diagram is drawn */
export const thicknessOf = (doc: Read): number =>
  typeof doc.thickness === 'number' && Number.isFinite(doc.thickness) && doc.thickness > 0 ? doc.thickness : 1;
/* the column a node states, counted from 0; none where it states none it can be */
export const statedColumn = (node: Node): number | undefined =>
  typeof node.column === 'number' && Number.isInteger(node.column) && node.column >= 1 ? node.column - 1 : undefined;

/* What is drawn: the places of the nodes and of the flows that take part, as said above. */
export function drawnOf(doc: Read): { nodes: number[]; flows: number[] } {
  const taken = new Set<string>();
  const nodes = doc.nodes.flatMap((node, at) => (node.id && !taken.has(node.id) ? (taken.add(node.id), [at]) : []));
  const ids = new Set(nodes.map(at => doc.nodes[at].id));
  const flows = doc.flows.flatMap((flow, at) =>
    ids.has(flow.from) && ids.has(flow.to) && flow.from !== flow.to && flow.id && !taken.has(flow.id)
      ? (taken.add(flow.id), [at])
      : [],
  );
  return { nodes, flows };
}

/* The column of each node that is drawn, by its id: as it states, or one past the furthest node that flows into it. */
function columnsOf(doc: Read, nodes: readonly number[], flows: readonly number[]): Map<string, number> {
  const ids = nodes.map(at => doc.nodes[at].id);
  const outgoing = new Map(ids.map(id => [id, [] as string[]]));
  for (const at of flows) {
    present(outgoing.get(doc.flows[at].from), 'outgoing.get(doc.flows[at].from)').push(doc.flows[at].to);
  }
  /* the flows that close no loop: a walk in the order of the document, leaving out each that reaches the walk */
  const state = new Map<string, number>();
  const forward: Array<[string, string]> = [];
  const walk = (id: string): void => {
    state.set(id, 1);
    for (const to of present(outgoing.get(id), 'outgoing.get(id)')) {
      const seen = state.get(to) ?? 0;
      if (seen === 1) {
        continue;
      }
      forward.push([id, to]);
      if (seen === 0) {
        walk(to);
      }
    }
    state.set(id, 2);
  };
  for (const id of ids) {
    if (!state.has(id)) {
      walk(id);
    }
  }
  const stated = new Map<string, number>();
  for (const at of nodes) {
    const column = statedColumn(doc.nodes[at]);
    if (column !== undefined) {
      stated.set(doc.nodes[at].id, column);
    }
  }
  /* the longest path over those flows, in an order in which each node comes after every node that flows into it; a
     node that states its column keeps it, so the flows into it place nothing */
  const edges = forward.filter(([, to]) => !stated.has(to));
  const into = new Map(ids.map(id => [id, 0]));
  for (const [, to] of edges) {
    into.set(to, present(into.get(to), 'into.get(to)') + 1);
  }
  const column = new Map(ids.map(id => [id, stated.get(id) ?? 0]));
  const ready = ids.filter(id => into.get(id) === 0);
  while (ready.length) {
    const id = present(ready.shift(), 'ready.shift()');
    for (const [from, to] of edges) {
      if (from !== id) {
        continue;
      }
      column.set(
        to,
        Math.max(present(column.get(to), 'column.get(to)'), present(column.get(id), 'column.get(id)') + 1),
      );
      into.set(to, present(into.get(to), 'into.get(to)') - 1);
      if (into.get(to) === 0) {
        ready.push(to);
      }
    }
  }
  return column;
}

/* the curve of a band: a ribbon whose two edges are the same curve, as thick as the band all along */
export function ribbon(x0: number, y0: number, x1: number, y1: number, thickness: number): string {
  const reach = Math.max(40, Math.abs(x1 - x0) / 2);
  const half = thickness / 2;
  const f = (n: number): string => n.toFixed(1);
  return (
    `M${f(x0)} ${f(y0 - half)}C${f(x0 + reach)} ${f(y0 - half)} ${f(x1 - reach)} ${f(y1 - half)} ${f(x1)} ${f(y1 - half)}` +
    `L${f(x1)} ${f(y1 + half)}C${f(x1 - reach)} ${f(y1 + half)} ${f(x0 + reach)} ${f(y0 + half)} ${f(x0)} ${f(y0 + half)}Z`
  );
}

/* the column nearest to a point of the plane, never before the first */
export const columnAt = (x: number): number =>
  Math.max(0, Math.round((x - GEOMETRY.left - GEOMETRY.width / 2) / GEOMETRY.pitch));

/* Every bar and band of a diagram as it is drawn, and how large its plane is. */
export function laidOut(doc: Read): Laid {
  const { nodes, flows } = drawnOf(doc);
  const placeOf = new Map(nodes.map(at => [doc.nodes[at].id, at]));
  const value = new Map<string, number>();
  const inflow = new Map<string, number>();
  const outflow = new Map<string, number>();
  for (const at of flows) {
    const flow = doc.flows[at];
    outflow.set(flow.from, (outflow.get(flow.from) ?? 0) + valueOf(flow));
    inflow.set(flow.to, (inflow.get(flow.to) ?? 0) + valueOf(flow));
  }
  for (const at of nodes) {
    const id = doc.nodes[at].id;
    value.set(id, Math.max(inflow.get(id) ?? 0, outflow.get(id) ?? 0));
  }
  const column = columnsOf(doc, nodes, flows);
  const count = nodes.length ? Math.max(...column.values()) + 1 : 0;
  const order: string[][] = Array.from({ length: count }, () => []);
  for (const at of nodes) {
    order[present(column.get(doc.nodes[at].id), 'column.get(doc.nodes[at].id)')].push(doc.nodes[at].id);
  }
  const sum = (ids: readonly string[], of: (id: string) => number): number => ids.reduce((all, id) => all + of(id), 0);
  const fullest = Math.max(0, ...order.map(ids => sum(ids, id => present(value.get(id), 'value.get(id)'))));
  const scale = fullest > 0 ? (GEOMETRY.base * thicknessOf(doc)) / fullest : 0;
  const height = new Map([...value].map(([id, v]) => [id, Math.max(GEOMETRY.least, v * scale)]));
  const tall = (ids: readonly string[]): number =>
    sum(ids, id => present(height.get(id), 'height.get(id)')) + Math.max(0, ids.length - 1) * GEOMETRY.gap;
  const extent = Math.max(0, ...order.map(tall));
  const thick = (at: number): number => valueOf(doc.flows[at]) * scale;
  const outgoing = new Map(nodes.map(at => [doc.nodes[at].id, [] as number[]]));
  const incoming = new Map(nodes.map(at => [doc.nodes[at].id, [] as number[]]));
  for (const at of flows) {
    present(outgoing.get(doc.flows[at].from), 'outgoing.get(doc.flows[at].from)').push(at);
    present(incoming.get(doc.flows[at].to), 'incoming.get(doc.flows[at].to)').push(at);
  }
  /* every column stacked from the top, centred on the tallest */
  const top = new Map<string, number>();
  for (const ids of order) {
    let y = (extent - tall(ids)) / 2;
    for (const id of ids) {
      top.set(id, y);
      y += present(height.get(id), 'height.get(id)') + GEOMETRY.gap;
    }
  }
  const centre = (id: string): number =>
    present(top.get(id), 'top.get(id)') + present(height.get(id), 'height.get(id)') / 2;
  /* the bands at a bar, in the order of the middles of the nodes at their other ends, and where each starts on it */
  const sorted = (list: readonly number[], end: 'from' | 'to'): number[] =>
    [...list].sort((a, b) => centre(doc.flows[a][end]) - centre(doc.flows[b][end]) || a - b);
  const offset = (list: readonly number[], end: 'from' | 'to', at: number): number => {
    let above = 0;
    for (const one of sorted(list, end)) {
      if (one === at) {
        return above;
      }
      above += thick(one);
    }
    return above;
  };
  const offsetOut = (at: number): number =>
    offset(present(outgoing.get(doc.flows[at].from), 'outgoing.get(doc.flows[at].from)'), 'to', at);
  const offsetIn = (at: number): number =>
    offset(present(incoming.get(doc.flows[at].to), 'incoming.get(doc.flows[at].to)'), 'from', at);
  /* within the extent, in order, never closer than the gap */
  const resolve = (ids: readonly string[]): void => {
    const floor = (i: number): number =>
      i === 0
        ? 0
        : present(top.get(ids[i - 1]), 'top.get(ids[i - 1])') +
          present(height.get(ids[i - 1]), 'height.get(ids[i - 1])') +
          GEOMETRY.gap;
    for (let i = 0; i < ids.length; i++) {
      top.set(ids[i], Math.max(present(top.get(ids[i]), 'top.get(ids[i])'), floor(i)));
    }
    for (let i = ids.length - 1; i >= 0; i--) {
      const ceiling =
        i === ids.length - 1 ? extent : present(top.get(ids[i + 1]), 'top.get(ids[i + 1])') - GEOMETRY.gap;
      top.set(
        ids[i],
        Math.min(
          present(top.get(ids[i]), 'top.get(ids[i])'),
          ceiling - present(height.get(ids[i]), 'height.get(ids[i])'),
        ),
      );
    }
    for (let i = 0; i < ids.length; i++) {
      top.set(ids[i], Math.max(present(top.get(ids[i]), 'top.get(ids[i])'), floor(i)));
    }
  };
  const forward = flows.filter(
    at =>
      present(column.get(doc.flows[at].to), 'column.get(doc.flows[at].to)') >
      present(column.get(doc.flows[at].from), 'column.get(doc.flows[at].from)'),
  );
  const pull = (id: string, along: readonly number[], level: (at: number) => number, alpha: number): void => {
    const weight = along.reduce((all, at) => all + valueOf(doc.flows[at]), 0);
    if (weight <= 0) {
      return;
    }
    const wanted = along.reduce((all, at) => all + level(at) * valueOf(doc.flows[at]), 0) / weight;
    top.set(id, present(top.get(id), 'top.get(id)') + (wanted - present(top.get(id), 'top.get(id)')) * alpha);
  };
  for (let pass = 0; pass < PASSES; pass++) {
    const alpha = Math.pow(0.99, pass);
    for (let c = count - 2; c >= 0; c--) {
      for (const id of order[c]) {
        pull(
          id,
          forward.filter(at => doc.flows[at].from === id),
          at => present(top.get(doc.flows[at].to), 'top.get(doc.flows[at].to)') + offsetIn(at) - offsetOut(at),
          alpha,
        );
      }
      resolve(order[c]);
    }
    for (let c = 1; c < count; c++) {
      for (const id of order[c]) {
        pull(
          id,
          forward.filter(at => doc.flows[at].to === id),
          at => present(top.get(doc.flows[at].from), 'top.get(doc.flows[at].from)') + offsetOut(at) - offsetIn(at),
          alpha,
        );
      }
      resolve(order[c]);
    }
  }
  for (const ids of order) {
    resolve(ids);
  }
  const round = (n: number): number => Math.round(n * 100) / 100;
  const bars: Bar[] = nodes.map(at => {
    const id = doc.nodes[at].id;
    return {
      at,
      id,
      column: present(column.get(id), 'column.get(id)'),
      value: present(value.get(id), 'value.get(id)'),
      x: GEOMETRY.left + present(column.get(id), 'column.get(id)') * GEOMETRY.pitch,
      y: GEOMETRY.top + round(present(top.get(id), 'top.get(id)')),
      height: round(present(height.get(id), 'height.get(id)')),
    };
  });
  const byNode = new Map(bars.map(bar => [bar.at, bar]));
  const barOf = (id: string): Bar =>
    present(
      byNode.get(present(placeOf.get(id), 'placeOf.get(id)')),
      "byNode.get(present(placeOf.get(id), 'placeOf.get(id)'))",
    );
  const bands: Band[] = flows.map(at => {
    const flow = doc.flows[at];
    const [from, to] = [barOf(flow.from), barOf(flow.to)];
    const raw = thick(at);
    const thickness = round(Math.max(GEOMETRY.thinnest, raw));
    const y0 = from.value > 0 ? from.y + offsetOut(at) + raw / 2 : from.y + from.height / 2;
    const y1 = to.value > 0 ? to.y + offsetIn(at) + raw / 2 : to.y + to.height / 2;
    const [x0, x1] = [from.x + GEOMETRY.width, to.x];
    return {
      at,
      id: flow.id,
      value: valueOf(flow),
      thickness,
      from,
      to,
      y0,
      y1,
      backward: to.column <= from.column,
      d: ribbon(x0, y0, x1, y1, thickness),
      middle: { x: (x0 + x1) / 2, y: (y0 + y1) / 2 },
    };
  });
  return {
    bars,
    bands,
    byNode,
    byFlow: new Map(bands.map(band => [band.at, band])),
    columns: order.map(ids => ids.map(id => present(placeOf.get(id), 'placeOf.get(id)'))),
    width: GEOMETRY.left + Math.max(0, count - 1) * GEOMETRY.pitch + GEOMETRY.width + GEOMETRY.right,
    height: GEOMETRY.top + Math.max(extent, GEOMETRY.least) + GEOMETRY.bottom,
  };
}

/* ---- Arrange diagram: the order of each column whose bands cross least ------------------------------------------ */

const SWEEPS = 24;
interface Between {
  left: string;
  right: string;
  value: number;
}

/* where each node's middle sits in its column, as a share of what the column carries */
function positionsOf(
  columns: ReadonlyArray<readonly string[]>,
  values: ReadonlyMap<string, number>,
): Map<string, number> {
  const positions = new Map<string, number>();
  const weight = (id: string): number => Math.max(values.get(id) ?? 0, 1e-6);
  for (const ids of columns) {
    const total = ids.reduce((all, id) => all + weight(id), 0);
    let above = 0;
    for (const id of ids) {
      positions.set(id, (above + weight(id) / 2) / total);
      above += weight(id);
    }
  }
  return positions;
}
/* how much the bands cross: for every two that cross, the product of their values */
function costOf(
  columns: ReadonlyArray<readonly string[]>,
  between: readonly Between[],
  columnOf: ReadonlyMap<string, number>,
  values: ReadonlyMap<string, number>,
): number {
  const positions = positionsOf(columns, values);
  const at = (flow: Between, c: number): number => {
    const [from, to] = [
      present(columnOf.get(flow.left), 'columnOf.get(flow.left)'),
      present(columnOf.get(flow.right), 'columnOf.get(flow.right)'),
    ];
    const t = (c - from) / (to - from);
    return (
      present(positions.get(flow.left), 'positions.get(flow.left)') +
      (present(positions.get(flow.right), 'positions.get(flow.right)') -
        present(positions.get(flow.left), 'positions.get(flow.left)')) *
        t
    );
  };
  let cost = 0;
  for (let i = 0; i < between.length; i++) {
    for (let j = i + 1; j < between.length; j++) {
      const [a, b] = [between[i], between[j]];
      if (a.left === b.left || a.right === b.right) {
        continue;
      }
      const start = Math.max(
        present(columnOf.get(a.left), 'columnOf.get(a.left)'),
        present(columnOf.get(b.left), 'columnOf.get(b.left)'),
      );
      const end = Math.min(
        present(columnOf.get(a.right), 'columnOf.get(a.right)'),
        present(columnOf.get(b.right), 'columnOf.get(b.right)'),
      );
      if (end <= start) {
        continue;
      }
      if ((at(a, start) - at(b, start)) * (at(a, end) - at(b, end)) < 0) {
        cost += Math.max(a.value, 1e-6) * Math.max(b.value, 1e-6);
      }
    }
  }
  return cost;
}
function arrangement(doc: Read): { laid: Laid; best: string[][]; cost: number; was: number } {
  const laid = laidOut(doc);
  const columnOf = new Map(laid.bars.map(bar => [bar.id, bar.column]));
  const values = new Map(laid.bars.map(bar => [bar.id, bar.value]));
  const between: Between[] = laid.bands
    .filter(band => band.from.column !== band.to.column)
    .map(band =>
      band.from.column < band.to.column
        ? { left: band.from.id, right: band.to.id, value: band.value }
        : { left: band.to.id, right: band.from.id, value: band.value },
    );
  let current = laid.columns.map(places => places.map(at => doc.nodes[at].id));
  let best = current.map(ids => [...ids]);
  const was = costOf(best, between, columnOf, values);
  let cost = was;
  for (let sweep = 0; sweep < SWEEPS && cost > 0; sweep++) {
    const rightwards = sweep % 2 === 0;
    const range = rightwards
      ? Array.from({ length: Math.max(0, current.length - 1) }, (_, i) => i + 1)
      : Array.from({ length: Math.max(0, current.length - 1) }, (_, i) => current.length - 2 - i);
    for (const c of range) {
      const positions = positionsOf(current, values);
      const pulls = new Map(
        current[c].map(id => {
          const along = between
            .filter(flow => (rightwards ? flow.right === id : flow.left === id))
            .map(flow => ({ other: rightwards ? flow.left : flow.right, value: flow.value }));
          const weight = along.reduce((all, one) => all + one.value, 0);
          return [
            id,
            weight > 0
              ? along.reduce(
                  (all, one) => all + present(positions.get(one.other), 'positions.get(one.other)') * one.value,
                  0,
                ) / weight
              : present(positions.get(id), 'positions.get(id)'),
          ];
        }),
      );
      current = current.map((ids, i) =>
        i === c
          ? ids
              .map((id, index) => ({ id, index }))
              .sort(
                (a, b) =>
                  present(pulls.get(a.id), 'pulls.get(a.id)') - present(pulls.get(b.id), 'pulls.get(b.id)') ||
                  a.index - b.index,
              )
              .map(one => one.id)
          : ids,
      );
    }
    const now = costOf(current, between, columnOf, values);
    if (now < cost - 1e-9) {
      cost = now;
      best = current.map(ids => [...ids]);
    }
  }
  return { laid, best, cost, was };
}
/* how much the bands of a diagram cross as it is now: 0 where no band crosses another */
export const crossingsOf = (doc: Read): number => arrangement(doc).was;
/* The places of the nodes in the order Arrange diagram gives them: each column's nodes take the places that column's
   nodes held, in their new order, so that a document that lists its nodes column by column, or mixed, keeps its shape;
   nodes that are not drawn keep their places. Undefined where nothing changes. */
export function arrangedOrder(doc: Read): number[] | undefined {
  const { laid, best } = arrangement(doc);
  const placeOf = new Map(laid.bars.map(bar => [bar.id, bar.at]));
  const queues = best.map(ids => ids.map(id => present(placeOf.get(id), 'placeOf.get(id)')));
  const order = doc.nodes.map((_, at) => {
    const bar = laid.byNode.get(at);
    return bar ? present(queues[bar.column].shift(), 'queues[bar.column].shift()') : at;
  });
  return order.every((at, place) => at === place) ? undefined : order;
}

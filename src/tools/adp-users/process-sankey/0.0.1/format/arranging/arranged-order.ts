/* The order of the nodes of each column with the fewest crossings. */
import { nth, present } from '../../../../../../core/platform/present';
import type { Read } from './geometry';
import { type Laid, laidOut } from './layout';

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
      const [a, b] = [nth(between, i), nth(between, j)];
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
  let current = laid.columns.map(places => places.map(at => nth(doc.nodes, at).id));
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
        nth(current, c).map(id => {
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
    return bar ? present(nth(queues, bar.column).shift(), 'queues[bar.column].shift()') : at;
  });
  return order.every((at, place) => at === place) ? undefined : order;
}

/* Where the boxes of a path dependency graph are: how large each is, where a new one finds room, and where all of them
   go where a person lets the graph be tidied up: the main path in a straight line from left to right, and what leads
   away from it above and below. */
import type { DeepReadonly, Point } from '../../../../../core/platform/shapes';
import type { PathDocument } from '../document';
import { startsOf, waysOf, worked } from './route';

type Graph = DeepReadonly<PathDocument>;
interface Size {
  readonly width: number;
  readonly height: number;
}

/** The box of a step, and that of something that holds the path. */
export const STEP_BOX: Size = { width: 156, height: 56 };
export const HOLD_BOX: Size = { width: 156, height: 42 };
/** How far a step is from the one before it, and from the one beside it. */
export const GAP = { x: 240, y: 100 } as const;
/* what stays free between two boxes */
const BETWEEN = 14;

const placedOf = (doc: Graph): Array<Point & Size> => [
  ...doc.steps.map(({ x, y }) => ({ x, y, ...STEP_BOX })),
  ...doc.gravity.map(({ x, y }) => ({ x, y, ...HOLD_BOX })),
];
/** The place nearest to one, down or up from it, where a box lies over no other. */
export function freeAt(doc: Graph, at: Point, size: Size): Point {
  const placed = placedOf(doc);
  const free = (y: number): boolean =>
    placed.every(
      one =>
        at.x >= one.x + one.width + BETWEEN ||
        one.x >= at.x + size.width + BETWEEN ||
        y >= one.y + one.height + BETWEEN ||
        one.y >= y + size.height + BETWEEN,
    );
  for (let off = 0; ; off += BETWEEN) {
    for (const y of [at.y + off, at.y - off]) {
      if (free(y)) {
        return { x: Math.round(at.x), y: Math.round(y) };
      }
    }
  }
}

/* how many steps come before each at most; a circle of ways ends at as many as there are steps */
function columnsOf(doc: Graph): Map<string, number> {
  const columns = new Map<string, number>(startsOf(doc).map(id => [id, 0] as const));
  const ways = waysOf(doc);
  for (let round = 0, moved = true; moved && round < doc.steps.length; round++) {
    moved = false;
    for (const way of ways) {
      const from = columns.get(way.from);
      if (from !== undefined && from + 1 < doc.steps.length && (columns.get(way.to) ?? -1) < from + 1) {
        columns.set(way.to, from + 1);
        moved = true;
      }
    }
  }
  return columns;
}
/* the rows in the order they are tried from one on: itself and those further from the main path before the others */
function rowsFrom(row: number, side: number): number[] {
  const rows = Array.from({ length: 80 }, (_, at) => (at % 2 ? -1 : 1) * Math.ceil(at / 2) * side);
  return row ? rows.sort((a, b) => Math.abs(a - row) - Math.abs(b - row) || Math.abs(b) - Math.abs(a)) : rows;
}

/** Puts every step and everything that holds the path in columns and rows. */
export function arrange(doc: PathDocument): string {
  const { mainSteps } = worked(doc);
  const columns = columnsOf(doc);
  const taken = new Set<string>();
  const rows = new Map<string, number>();
  let side = 1;
  const settle = (column: number, near: number): number => {
    side = -side;
    const row = rowsFrom(near, side).find(one => one !== 0 && !taken.has(`${column} ${one}`)) ?? 0;
    taken.add(`${column} ${row}`);
    return row;
  };
  const before = new Map(waysOf(doc).map(way => [way.to, way.from] as const));
  const inOrder = [...doc.steps].sort((a, b) => (columns.get(a.id) ?? 0) - (columns.get(b.id) ?? 0));
  for (const step of inOrder) {
    const column = columns.get(step.id) ?? 0;
    const row = mainSteps.has(step.id) ? 0 : settle(column, rows.get(before.get(step.id) ?? '') ?? 0);
    rows.set(step.id, row);
    [step.x, step.y] = [column * GAP.x, row * GAP.y];
  }
  for (const one of doc.gravity) {
    const column = columns.get(one.step) ?? 0;
    const row = settle(column, rows.get(one.step) ?? 0);
    [one.x, one.y] = [
      column * GAP.x + (STEP_BOX.width - HOLD_BOX.width) / 2,
      row * GAP.y + (STEP_BOX.height - HOLD_BOX.height) / 2,
    ];
  }
  return '';
}

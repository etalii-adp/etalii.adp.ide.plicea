/* Where the names stand in the Visualization of a path dependency graph: each beside what it names, on the side where
   it lies over the fewest lines, doors and other names. Nothing here draws. */
import type { PlaneBox, Point } from '../../../../../../core/client/portal/tool/kit';

/** The side of what it names that a name stands on. */
export type Label = 'below' | 'above' | 'right' | 'left';
interface Named {
  readonly id: string;
  readonly name: string;
  /* a second line of its own is under the name: when a step was, or how strongly gravity holds */
  readonly when: boolean;
  readonly at: Point;
}

/* the widest a name is, about how wide a letter and how high a line is, and how far from the middle it begins */
export const WIDEST = 124;
const LETTER = 7;
const LINE = 16;
const OFF = 17;
/* what it costs to lie over a name, a place, a door and a point of a line */
const COST = { name: 40, place: 30, door: 14, line: 3 } as const;
const SIDES: readonly Label[] = ['below', 'above', 'right', 'left'];

function sized({ name, when }: Named): { width: number; height: number } {
  const wide = name.length * LETTER;
  return {
    width: Math.min(WIDEST, wide),
    height: LINE * (Math.min(3, Math.ceil(wide / (WIDEST - LETTER * 2))) + (when ? 1 : 0)),
  };
}
function boxAt(named: Named, side: Label): PlaneBox {
  const { width, height } = sized(named);
  const { x, y } = named.at;
  const beside = side === 'left' || side === 'right';
  return {
    x: beside ? (side === 'right' ? x + OFF : x - OFF - width) : x - width / 2,
    y: beside ? y - height / 2 : side === 'below' ? y + OFF : y - OFF - height,
    width,
    height,
  };
}
const over = (box: PlaneBox, { x, y }: Point, around = 0): boolean =>
  x > box.x - around && x < box.x + box.width + around && y > box.y - around && y < box.y + box.height + around;
const meet = (a: PlaneBox, b: PlaneBox): boolean =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/** The side every name stands on, by the id of what it names. */
export function labelsOf(
  named: readonly Named[],
  lines: readonly Point[],
  doors: readonly Point[],
): ReadonlyMap<string, Label> {
  const placed: PlaneBox[] = [];
  const sides = new Map<string, Label>();
  for (const one of named) {
    let best = { side: 'below' as Label, box: boxAt(one, 'below'), cost: Number.POSITIVE_INFINITY };
    for (const side of SIDES) {
      const box = boxAt(one, side);
      const cost =
        COST.name * placed.filter(other => meet(box, other)).length +
        COST.place * named.filter(other => other !== one && over(box, other.at, OFF - 4)).length +
        COST.door * doors.filter(door => over(box, door, 10)).length +
        COST.line * lines.filter(point => over(box, point)).length;
      if (cost < best.cost) {
        best = { side, box, cost };
      }
    }
    placed.push(best.box);
    sides.set(one.id, best.side);
  }
  return sides;
}

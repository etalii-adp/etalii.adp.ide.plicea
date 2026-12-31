/* What the plan is drawn with besides the elements: how far it is zoomed, the hints of what is drawn, the box a new thing
   would stand in, the grid, and the handles on what is selected. */
import type { PlaneView, Presence } from '../../../../../../core/client/portal/tool/kit';
import { DEFAULTS, type KindName } from '../../format/schema/kinds';
import type { Vec2 } from '../../format/shapes/vectors';
import { metres } from '../../format/words';
import { spanOf, type Drawn, type wallNear } from './floor';
import type { Handle, PlanLooks } from './plan-looks';

/* how far the plan is zoomed out and in, in pixels a meter */
export const LIMITS = { least: 0.2, most: 2000 };
/* how near the pointer is to something for it to be taken there, in pixels */
export const NEAR = 10;
/* a press that moves less than this is a click */
export const STILL = 4;
export const OUTLINES: ReadonlySet<string> = new Set(['slab', 'space', 'roof']);
export const LINES: ReadonlySet<string> = new Set(['wall', 'beam']);

/** Points as the path of an outline, closed or not. */
export const pathOf = (points: readonly Vec2[], closed = true): string =>
  points.map(([x, y], at) => `${at ? 'L' : 'M'}${metres(x)} ${metres(-y)}`).join('') + (closed ? 'z' : '');
export const HINTS: Readonly<Record<string, string>> = {
  wall: 'Click where the wall starts, then at each corner. Double-click, right-click or Esc ends it.',
  beam: 'Click where the beam starts, and where it ends.',
  slab: 'Click each corner of the slab, and the first one again to close it.',
  space: 'Click each corner of the room, and the first one again to close it.',
  roof: 'Click each corner of the roof, and the first one again to close it.',
  door: 'Click on a wall to put a door in it.',
  window: 'Click on a wall to put a window in it.',
};
/* the box a thing would stand in, by its first measures */
export function ghostOf(entry: string, kind: KindName, at: Vec2): Vec2[] {
  const { Width = 1, Depth = 1, Length = 8, Span = 6, Steps = 16, Tread = 0.27 } = DEFAULTS[kind];
  const [x, y] = at;
  const [from, to, half] =
    entry === 'stair'
      ? [0, Steps * Tread, Width / 2]
      : entry === 'gable'
        ? [-Length / 2, Length / 2, Span / 2]
        : [-Width / 2, Width / 2, Depth / 2];
  return [
    [x + from, y - half],
    [x + to, y - half],
    [x + to, y + half],
    [x + from, y + half],
  ];
}
/* the steps of the grid in meters, each with the number of steps from one strong line to the next */
const STEPS = [
  { step: 0.1, every: 10 },
  { step: 0.5, every: 2 },
  { step: 1, every: 10 },
  { step: 5, every: 2 },
  { step: 10, every: 10 },
  { step: 50, every: 2 },
  { step: 100, every: 10 },
];
/* the lines of the grid: a step that is a hand wide on the screen at most */
export const gridFor = (k: number): { step: number; strong: number } => {
  const { step, every } = STEPS.find(one => one.step * k >= 9) ?? { step: 500, every: 2 };
  return { step, strong: step * every };
};
export const fitted = (
  box: { least: Vec2; most: Vec2 } | undefined,
  { width, height }: { width: number; height: number },
): PlaneView => {
  const { least, most } = box ?? { least: [-5, -4] satisfies Vec2, most: [5, 4] satisfies Vec2 };
  const [wide, high] = [Math.max(1, most[0] - least[0]), Math.max(1, most[1] - least[1])];
  const k = Math.max(LIMITS.least, Math.min(200, (width - 64) / wide, (height - 110) / high));
  return { k, x: width / 2 - ((least[0] + most[0]) / 2) * k, y: height / 2 + ((least[1] + most[1]) / 2) * k };
};
/** What a door or a window would fill of the wall that is near, or the box anything else would stand in. */
export function ghostAt(
  way: string,
  kind: KindName | undefined,
  pointer: Vec2 | undefined,
  wallAt: ReturnType<typeof wallNear>,
): Vec2[] | undefined {
  if (!kind || !pointer || LINES.has(way) || OUTLINES.has(way)) {
    return undefined;
  }
  if (way === 'door' || way === 'window') {
    const { wall, along } = wallAt ?? {};
    if (!wall?.start || !wall.end || along === undefined) {
      return undefined;
    }
    const long = spanOf(wall.start, wall.end).long || 1;
    const [x, y] = [(wall.end[0] - wall.start[0]) / long, (wall.end[1] - wall.start[1]) / long];
    const { Width = 1 } = DEFAULTS[kind];
    const half = (wall.dims.Thickness ?? 0.2) / 2 + 0.02;
    const from = Math.max(0, Math.min(long - Width, along - Width / 2));
    const spot = (a: number, b: number): Vec2 => [
      (wall.start?.[0] ?? 0) + x * a - y * b,
      (wall.start?.[1] ?? 0) + y * a + x * b,
    ];
    return [spot(from, -half), spot(from + Width, -half), spot(from + Width, half), spot(from, half)];
  }
  return ghostOf(way, kind, pointer);
}
/** The corners of a line or an outline with one of them elsewhere, or with a new one after it. */
export const reshaped = (
  was: readonly Vec2[],
  { index, makes, at }: { index: number; makes: boolean; at: Vec2 },
): Vec2[] =>
  makes
    ? [...was.slice(0, index + 1), at, ...was.slice(index + 1)]
    : was.map((corner, place) => (place === index ? at : corner));
/** The handles on the ends of a line, or on the corners and the middles of the sides of an outline. */
export const handlesOf = (line: readonly Vec2[] | undefined, outline: readonly Vec2[] | undefined): Handle[] =>
  line
    ? line.map((place, index) => ({ at: place, index, makes: false }))
    : (outline ?? []).flatMap((place, index, all) => [
        { at: place, index, makes: false },
        { at: spanOf(place, all[(index + 1) % all.length] ?? place).at, index, makes: true },
      ]);
/** The boxes around what the others who share the model have selected. */
export function othersOn(shared: Presence | null, drawn: readonly Drawn[]): PlanLooks['others'] {
  const boxes = new Map(drawn.map(some => [some.id, some]));
  return (shared?.others ?? []).map(who => ({
    who,
    boxes: who.selection.flatMap(id => {
      const box = boxes.get(id);
      return box
        ? [
            {
              x: box.least[0],
              y: -box.most[1],
              width: box.most[0] - box.least[0],
              height: box.most[1] - box.least[1],
            },
          ]
        : [];
    }),
  }));
}

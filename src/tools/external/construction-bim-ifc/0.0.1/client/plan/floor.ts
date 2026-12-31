/* What a storey looks like from above, worked out without a page: the lines of each element as a floor plan has them,
   and where the pointer is taken to while something is drawn. Everything is in meters, x to the right and y up; what
   draws it (plan.tsx) turns y over. */
import { elementsOf, type Element } from '../../format/elements';
import { hostOf, openingBox, openingOf, wallFrame } from '../../format/shapes/frames';
import type { Entity, Model } from '../../format/model';
import { frameOf } from '../../format/shapes/placing';
import { shapeOf } from '../../format/shapes/shapes';
import { areaOf, distinct, hullOf, middleOf, placedAt, type Vec2, type Vec3 } from '../../format/shapes/vectors';
import { metres } from '../../format/words';
import { solidsOf } from '../../format/write';

export interface Drawn {
  readonly id: string;
  /** what it is drawn as: a wall, a door */
  readonly look: 'wall' | 'door' | 'window' | 'slab' | 'space' | 'roof' | 'beam' | 'stair' | 'post' | 'other';
  /** the filled outlines, holes among them */
  readonly rings: ReadonlyArray<readonly Vec2[]>;
  /** the lines drawn over them */
  readonly lines: ReadonlyArray<readonly Vec2[]>;
  readonly label?: { readonly at: Vec2; readonly said: readonly string[] };
  readonly least: Vec2;
  readonly most: Vec2;
}
/* what lies under another is drawn first */
const ORDER: ReadonlyArray<Drawn['look']> = [
  'slab',
  'space',
  'other',
  'stair',
  'post',
  'wall',
  'door',
  'window',
  'beam',
  'roof',
];

const lookOf = ({ type, made }: Element): Drawn['look'] => {
  switch (type) {
    case 'IfcWall':
    case 'IfcWallStandardCase':
    case 'IfcCurtainWall':
      return 'wall';
    case 'IfcDoor':
    case 'IfcDoorStandardCase':
      return 'door';
    case 'IfcWindow':
    case 'IfcWindowStandardCase':
      return 'window';
    case 'IfcSlab':
    case 'IfcSlabStandardCase':
    case 'IfcCovering':
    case 'IfcFooting':
      return 'slab';
    case 'IfcSpace':
      return 'space';
    case 'IfcRoof':
      return 'roof';
    case 'IfcColumn':
    case 'IfcColumnStandardCase':
      return 'post';
    default:
      return made === 'beam' || type === 'IfcMember' ? 'beam' : made === 'stair' ? 'stair' : 'other';
  }
};

const flat = ([x, y]: Vec3): Vec2 => [x, y];
const isUp = (v: Vec3): boolean => Math.abs(v[2]) > 1 - 1e-6;
/* the outlines of solids that stand upright, seen from above */
function ringsOf(model: Model, entity: Entity): Vec2[][] | undefined {
  const solids = solidsOf(model, entity);
  if (!solids?.every(one => isUp(one.at.z) && isUp(one.way))) {
    return undefined;
  }
  const at = frameOf(model, entity);
  const seen = (ring: readonly Vec2[], solid: (typeof solids)[number]): Vec2[] =>
    ring.map(([x, y]) => flat(placedAt(at, placedAt(solid.at, [x, y, 0]))));
  return solids.flatMap(one => [seen(one.outer, one), ...one.holes.map(hole => seen(hole, one))]);
}
const hullAround = (model: Model, entity: Entity): Vec2[] =>
  hullOf(shapeOf(model, entity).parts.flatMap(one => one.faces.flatMap(face => face.map(flat))));

/* a door or a window as a plan has it: the gap in its wall, the leaf of a door with the way it swings, the glass of a
   window */
function filling(model: Model, entity: Entity, door: boolean): Pick<Drawn, 'rings' | 'lines'> | undefined {
  const opening = openingOf(model, entity);
  const host = hostOf(model, entity);
  const around = host && wallFrame(model, host);
  const box = opening && around && openingBox(model, opening, around.frame);
  if (!around || !box) {
    return undefined;
  }
  const at = (x: number, y: number): Vec2 => flat(placedAt(around.frame, [x, y, 0]));
  const { offset, width } = box;
  const { from, to } = around;
  const end = offset + width;
  const rings = [[at(offset, from), at(end, from), at(end, to), at(offset, to)]];
  if (!door) {
    const middle = (from + to) / 2;
    return { rings, lines: [[at(offset, middle), at(end, middle)]] };
  }
  const swing = Array.from({ length: 13 }, (_one, step) => {
    const angle = (step / 12) * (Math.PI / 2);
    return at(offset + Math.cos(angle) * width, to + Math.sin(angle) * width);
  });
  return { rings, lines: [[at(offset, to), at(offset, to + width)], swing] };
}
/* the steps of a stair, and the arrow that points up them */
function steps(one: Element): Vec2[][] {
  const { Steps = 0, Tread = 0, Width = 0 } = one.dims;
  const turn = (one.turn * Math.PI) / 180;
  const at = (x: number, y: number): Vec2 => [
    one.at[0] + x * Math.cos(turn) - y * Math.sin(turn),
    one.at[1] + x * Math.sin(turn) + y * Math.cos(turn),
  ];
  const run = Steps * Tread;
  const tip = Math.min(0.25, Width / 3);
  return [
    ...Array.from({ length: Math.max(0, Math.min(200, Steps) - 1) }, (_one, step) => [
      at((step + 1) * Tread, -Width / 2),
      at((step + 1) * Tread, Width / 2),
    ]),
    [at(Tread / 2, 0), at(run - Tread / 2, 0)],
    [at(run - Tread / 2 - tip, -tip / 2), at(run - Tread / 2, 0), at(run - Tread / 2 - tip, tip / 2)],
  ];
}
/* the line of the ridge of a roof of two slopes */
function ridge(one: Element): Vec2[][] {
  const { Length = 0 } = one.dims;
  const turn = (one.turn * Math.PI) / 180;
  const [x, y] = [(Math.cos(turn) * Length) / 2, (Math.sin(turn) * Length) / 2];
  return [
    [
      [one.at[0] - x, one.at[1] - y],
      [one.at[0] + x, one.at[1] + y],
    ],
  ];
}

function drawn(model: Model, one: Element): Drawn | undefined {
  const entity = model.get(one.id);
  if (!entity) {
    return undefined;
  }
  const look = lookOf(one);
  const filled = look === 'door' || look === 'window' ? filling(model, entity, look === 'door') : undefined;
  const rings = filled?.rings ?? ringsOf(model, entity) ?? [hullAround(model, entity)];
  const points = rings.flat();
  if (points.length < 3) {
    return undefined;
  }
  const least = points.reduce<Vec2>(([x, y], p) => [Math.min(x, p[0]), Math.min(y, p[1])], [Infinity, Infinity]);
  const most = points.reduce<Vec2>(([x, y], p) => [Math.max(x, p[0]), Math.max(y, p[1])], [-Infinity, -Infinity]);
  const [outer = []] = rings;
  return {
    id: one.id,
    look,
    rings,
    lines: filled?.lines ?? (one.made === 'stair' ? steps(one) : one.made === 'gable' ? ridge(one) : []),
    ...(look === 'space'
      ? {
          label: {
            at: middleOf(outer),
            said: [
              one.name || 'Room',
              `${metres(Math.round(Math.abs(rings.reduce((sum, ring, at) => sum + (at ? -1 : 1) * Math.abs(areaOf(ring)), 0)) * 100) / 100)} m²`,
            ],
          },
        }
      : {}),
    least,
    most,
  };
}
const kept = new WeakMap<Model, Map<string, Drawn | undefined>>();
/** What a plan draws of the elements of a storey, what lies under another first; of every element where none is said. */
export function planOf(model: Model, storey: string | undefined): Drawn[] {
  let known = kept.get(model);
  if (!known) {
    known = new Map();
    kept.set(model, known);
  }
  const all = known;
  return elementsOf(model)
    .filter(one => storey === undefined || (one.storey ?? '') === storey)
    .flatMap(one => {
      if (!all.has(one.id)) {
        all.set(one.id, drawn(model, one));
      }
      return all.get(one.id) ?? [];
    })
    .sort((a, b) => ORDER.indexOf(a.look) - ORDER.indexOf(b.look));
}
/** The box around what is drawn. */
export function boxOf(all: readonly Drawn[]): { least: Vec2; most: Vec2 } | undefined {
  const [first, ...rest] = all;
  return (
    first &&
    rest.reduce<{ least: Vec2; most: Vec2 }>(
      ({ least, most }, one) => ({
        least: [Math.min(least[0], one.least[0]), Math.min(least[1], one.least[1])],
        most: [Math.max(most[0], one.most[0]), Math.max(most[1], one.most[1])],
      }),
      { least: first.least, most: first.most },
    )
  );
}

/* ---- where the pointer is taken to ---- */

const far = (a: Vec2, b: Vec2): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** The place of a line nearest to a point, and how far along the line it is. */
export function onLine(a: Vec2, b: Vec2, p: Vec2): { at: Vec2; along: number } {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const long = dx * dx + dy * dy;
  const share = long ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / long)) : 0;
  return { at: [a[0] + dx * share, a[1] + dy * share], along: share * Math.sqrt(long) };
}
const toGrid = (value: number, step: number): number => Math.round(Math.round(value / step) * step * 1e4) / 1e4 || 0;

export interface Snapping {
  /** how far, in meters, something takes the pointer to it */
  readonly reach: number;
  /** the place the line that is drawn comes from, which it is kept level or upright with */
  readonly from?: Vec2 | undefined;
  /** what is not snapped to: what is dragged itself */
  readonly but?: string | undefined;
  /** whether nothing takes the pointer but a grid of a centimeter */
  readonly free?: boolean;
}
/** Where a point is taken to: a corner or an end that is near, a line that is near, or else the grid of ten
    centimeters, level or upright with where the line comes from. */
export function snapped(elements: readonly Element[], p: Vec2, { reach, from, but, free }: Snapping): Vec2 {
  if (free) {
    return [toGrid(p[0], 0.01), toGrid(p[1], 0.01)];
  }
  const others = elements.filter(one => one.id !== but && one.made !== 'filling');
  const corners = others.flatMap(one => [
    ...(one.start && one.end ? [one.start, one.end] : []),
    ...(one.outline ?? []),
  ]);
  const near = corners.reduce<Vec2 | undefined>(
    (best, one) => (far(one, p) <= reach && (!best || far(one, p) < far(best, p)) ? one : best),
    undefined,
  );
  if (near) {
    return near;
  }
  const straight: Vec2 = from
    ? [Math.abs(p[0] - from[0]) <= reach ? from[0] : p[0], Math.abs(p[1] - from[1]) <= reach ? from[1] : p[1]]
    : p;
  for (const one of others) {
    if (one.made === 'wall' && one.start && one.end) {
      const { at } = onLine(one.start, one.end, straight);
      if (far(at, p) <= reach) {
        /* a wall that runs level or upright keeps the place along it on the grid */
        const [level, upright] = [one.start[1] === one.end[1], one.start[0] === one.end[0]];
        return [
          upright || straight[0] === from?.[0] ? at[0] : toGrid(at[0], 0.1),
          level || straight[1] === from?.[1] ? at[1] : toGrid(at[1], 0.1),
        ];
      }
    }
  }
  return [
    straight[0] === from?.[0] ? straight[0] : toGrid(straight[0], 0.1),
    straight[1] === from?.[1] ? straight[1] : toGrid(straight[1], 0.1),
  ];
}
/** The wall a door or a window would go into, where one is near, and how far along it. */
export function wallNear(
  elements: readonly Element[],
  p: Vec2,
  reach: number,
): { wall: Element; along: number } | undefined {
  let best: { wall: Element; along: number; away: number } | undefined;
  for (const wall of elements) {
    if (wall.made === 'wall' && wall.start && wall.end) {
      const { at, along } = onLine(wall.start, wall.end, p);
      const away = far(at, p) - (wall.dims.Thickness ?? 0) / 2;
      if (away <= reach && (!best || away < best.away)) {
        best = { wall, along: Math.round(along * 20) / 20, away };
      }
    }
  }
  return best;
}
/** Whether an outline that is drawn is closed by a click: on its first corner. */
export const closes = (points: readonly Vec2[], at: Vec2, reach: number): boolean =>
  points.length > 2 && !!points[0] && far(points[0], at) <= reach;
/** The corners of an outline, each once. */
export const cornersOf = (points: readonly Vec2[]): Vec2[] => distinct(points);
/** The middle between two places, and how far they are apart. */
export const spanOf = (a: Vec2, b: Vec2): { at: Vec2; long: number } => ({
  at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
  long: far(a, b),
});

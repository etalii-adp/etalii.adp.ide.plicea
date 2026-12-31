/* The elements of a building with the measures they are made by: a wall has a line it stands on, a thickness and a
   height; a window has its place along the wall it is in. The measures are read from the shapes the file has, so that
   a model another program wrote has them too, and a shape that has no such measures can still be moved, turned and
   looked at. Lengths are meters, angles degrees, and places are those of the whole model with z up. */
import {
  cutOf,
  heightOf,
  hostOf,
  inPlan,
  isFitted,
  isUp,
  near,
  openingBox,
  openingOf,
  round,
  sideways,
  storeyOf,
  turnOf,
  wallFrame,
} from './shapes/frames';
import { gableProfile, stairProfile } from './shapes/made-shapes';
import type { Entity, Model } from './model';
import { frameOf } from './shapes/placing';
import { typeOf, type Shape } from './shapes/shapes';
import { boundsOf } from './shapes/solids';
import { unitsOf } from './schema/units';
import {
  add,
  areaOf,
  placedAt,
  seenFrom,
  times,
  turnedBy,
  type Placement,
  type Vec2,
  type Vec3,
} from './shapes/vectors';
import { solidsOf, type Profile } from './write';

/** How an element is made: by a line, in a wall, by an outline, by a middle, or by a shape without measures. */
export type Made = 'wall' | 'filling' | 'outline' | 'post' | 'beam' | 'gable' | 'stair' | 'free';
/** The measures of an element by their names; which it has follows from how it is made. */
export type Dims = Readonly<Record<string, number>>;
export interface Element {
  readonly id: string;
  /** the entity it is: IfcWall */
  readonly type: string;
  readonly made: Made;
  readonly name: string;
  readonly dims: Dims;
  /** the names of the measures that can be set */
  readonly sets: readonly string[];
  /** where its origin is, and how far it is turned around z, in degrees */
  readonly at: Vec3;
  readonly turn: number;
  /** the line of a wall or a beam */
  readonly start?: Vec2;
  readonly end?: Vec2;
  /** the corners of an outline */
  readonly outline?: readonly Vec2[];
  readonly holes?: ReadonlyArray<readonly Vec2[]>;
  readonly storey?: string;
  /** the wall a door or a window is in */
  readonly host?: string;
  /** the type it is an occurrence of */
  readonly of?: string;
}

/* ---- the measures ---- */

type Read = Omit<Element, 'id' | 'type' | 'name' | 'storey' | 'of'>;

function wall(model: Model, object: Entity, base: number): Read | undefined {
  const found = wallFrame(model, object);
  if (!found) {
    return undefined;
  }
  const { frame, length, from, to, height } = found;
  return {
    made: 'wall',
    dims: { Length: length, Thickness: round(to - from), Height: height, Base: round(frame.o[2] - base) },
    sets: ['Length', 'Thickness', 'Height', 'Base'],
    at: frame.o,
    turn: turnOf(frame.x),
    start: inPlan(frame, [0, 0]),
    end: inPlan(frame, [length, 0]),
  };
}
function filling(model: Model, object: Entity): Read | undefined {
  const opening = openingOf(model, object);
  const host = cutOf(model, opening);
  const around = host && wallFrame(model, host);
  const box = around && opening && openingBox(model, opening, around.frame);
  if (!box) {
    return undefined;
  }
  const at = placedAt(around.frame, [box.offset, (around.from + around.to) / 2, box.sill]);
  return {
    made: 'filling',
    dims: { Width: box.width, Height: box.height, Sill: box.sill, Offset: box.offset },
    sets: isFitted(model, object) ? ['Width', 'Height', 'Sill', 'Offset'] : ['Sill', 'Offset'],
    at,
    turn: turnOf(around.frame.x),
    start: inPlan(around.frame, [box.offset, (around.from + around.to) / 2]),
    end: inPlan(around.frame, [box.offset + box.width, (around.from + around.to) / 2]),
    host: host.id,
  };
}
/* whether two rings of corners are the same, wherever each starts and whichever way it runs */
function sameRing(a: readonly Vec2[], b: readonly Vec2[]): boolean {
  if (a.length !== b.length || !a.length) {
    return false;
  }
  const fits = (ring: readonly Vec2[], from: number): boolean =>
    a.every(([x, y], at) => {
      const other = ring[(from + at) % ring.length];
      return !!other && near(x, other[0], 1e-3) && near(y, other[1], 1e-3);
    });
  const back = [...b].reverse();
  return b.some((_one, from) => fits(b, from) || fits(back, from));
}
/* the corners of a solid that lies on its side, in the plane of two directions of its element */
const seenIn = (outer: readonly Vec2[], at: Placement, plane: Placement): Vec2[] =>
  outer.map(([x, y]) => {
    const p = seenFrom(plane, placedAt(at, [x, y, 0]));
    return [p[0], p[1]];
  });

function gable(model: Model, object: Entity, base: number): Read | undefined {
  const [solid, more] = solidsOf(model, object) ?? [];
  const at = frameOf(model, object);
  if (!solid || more || !isUp(at.z) || !isUp(solid.way) || !near(Math.abs(solid.at.z[0]), 1)) {
    return undefined;
  }
  const seen = seenIn(solid.outer, solid.at, sideways([0, 0, 0], [0, 1, 0], [0, 0, 1]));
  const box = boundsOf([seen.map(([x, y]): Vec3 => [x, y, 0])]);
  const left = seen.filter(([x]) => box && near(x, box.least[0], 1e-3)).map(([, y]) => y);
  const span = box ? box.most[0] - box.least[0] : 0;
  const thick = Math.max(...left) - Math.min(...left);
  const rise = box ? box.most[1] - box.least[1] - thick : 0;
  if (!box || !sameRing(seen, gableProfile(span, rise, thick))) {
    return undefined;
  }
  return {
    made: 'gable',
    dims: {
      Length: round(solid.depth),
      Span: round(span),
      Rise: round(rise),
      Thickness: round(thick),
      Base: round(at.o[2] - base),
    },
    sets: ['Length', 'Span', 'Rise', 'Thickness', 'Base'],
    at: at.o,
    turn: turnOf(at.x),
  };
}
function stair(model: Model, object: Entity, base: number): Read | undefined {
  const [solid, more] = solidsOf(model, object) ?? [];
  const at = frameOf(model, object);
  if (!solid || more || !isUp(at.z) || !isUp(solid.way) || !near(Math.abs(solid.at.z[1]), 1)) {
    return undefined;
  }
  const seen = seenIn(solid.outer, solid.at, sideways([0, 0, 0], [1, 0, 0], [0, 0, 1]));
  const steps = (seen.length - 2) / 2;
  const run = Math.max(...seen.map(p => p[0]));
  const rise = Math.max(...seen.map(p => p[1]));
  if (!Number.isInteger(steps) || steps < 1 || !sameRing(seen, stairProfile(steps, rise / steps, run / steps))) {
    return undefined;
  }
  return {
    made: 'stair',
    dims: {
      Width: round(solid.depth),
      Steps: steps,
      Riser: round(rise / steps),
      Tread: round(run / steps),
      Base: round(at.o[2] - base),
    },
    sets: ['Width', 'Steps', 'Riser', 'Tread', 'Base'],
    at: at.o,
    turn: turnOf(at.x),
  };
}
/* the box or the round a solid is drawn along, where its profile is one around the middle */
function profileSaid(model: Model, item: Entity): Profile | undefined {
  const profile = model.one(item, 'SweptArea');
  const by = unitsOf(model).length;
  if (profile?.type === 'IfcRectangleProfileDef') {
    return {
      is: 'box',
      width: round((model.number(profile, 'XDim') ?? 0) * by),
      height: round((model.number(profile, 'YDim') ?? 0) * by),
    };
  }
  return profile?.type === 'IfcCircleProfileDef'
    ? { is: 'round', diameter: round((model.number(profile, 'Radius') ?? 0) * 2 * by) }
    : undefined;
}
function beam(model: Model, object: Entity, base: number): Read | undefined {
  const [solid, more] = solidsOf(model, object) ?? [];
  if (!solid || more || !isUp(solid.way)) {
    return undefined;
  }
  const at = frameOf(model, object);
  const along = turnedBy(at, solid.at.z);
  const profile = profileSaid(model, solid.item);
  if (!near(along[2], 0) || profile?.is !== 'box') {
    return undefined;
  }
  /* which side of the profile stands up */
  const upright = Math.abs(turnedBy(at, solid.at.y)[2]) > 0.999;
  if (!upright && Math.abs(turnedBy(at, solid.at.x)[2]) < 0.999) {
    return undefined;
  }
  const box = boundsOf([solid.outer.map(([x, y]): Vec3 => [x, y, 0])]);
  if (!box) {
    return undefined;
  }
  const middle: Vec3 = [(box.least[0] + box.most[0]) / 2, (box.least[1] + box.most[1]) / 2, 0];
  const start = placedAt(at, placedAt(solid.at, middle));
  const end = add(start, times(along, solid.depth));
  return {
    made: 'beam',
    dims: {
      Length: round(solid.depth),
      Width: upright ? profile.width : profile.height,
      Depth: upright ? profile.height : profile.width,
      Level: round(start[2] - base),
    },
    sets: ['Length', 'Width', 'Depth', 'Level'],
    at: start,
    turn: turnOf(along),
    start: [round(start[0]), round(start[1])],
    end: [round(end[0]), round(end[1])],
  };
}
function upright(model: Model, object: Entity, base: number): Read | undefined {
  const [solid, more] = solidsOf(model, object) ?? [];
  const at = frameOf(model, object);
  if (!solid || more || !isUp(at.z) || !isUp(solid.at.z) || !isUp(solid.way)) {
    return undefined;
  }
  const profile = model.is(object, 'IfcSpatialElement') ? undefined : profileSaid(model, solid.item);
  const foot = placedAt(at, solid.at.o);
  const Base = round(foot[2] - base);
  if (profile && !isFlat(model, object)) {
    const box = boundsOf([solid.outer.map(([x, y]): Vec3 => [x, y, 0])]);
    const middle: Vec3 = box ? [(box.least[0] + box.most[0]) / 2, (box.least[1] + box.most[1]) / 2, 0] : [0, 0, 0];
    const dims: Dims =
      profile.is === 'round'
        ? { Diameter: profile.diameter, Height: round(solid.depth), Base }
        : profile.is === 'box'
          ? { Width: profile.width, Depth: profile.height, Height: round(solid.depth), Base }
          : {};
    return {
      made: 'post',
      dims,
      sets: Object.keys(dims),
      at: placedAt(at, placedAt(solid.at, middle)),
      turn: turnOf(turnedBy(at, solid.at.x)),
    };
  }
  const plan = (points: readonly Vec2[]): Vec2[] => {
    const seen = points.map(([x, y]) => inPlan(at, [...placedAt(solid.at, [x, y, 0])].slice(0, 2) as [number, number]));
    return areaOf(seen) < 0 ? seen.reverse() : seen;
  };
  const height = isFlat(model, object) ? 'Thickness' : 'Height';
  return {
    made: 'outline',
    dims: { [height]: round(solid.depth), Base },
    sets: [height, 'Base'],
    at: foot,
    turn: turnOf(at.x),
    outline: plan(solid.outer),
    holes: solid.holes.map(plan),
  };
}
/* what lies flat, whose height is a thickness */
const isFlat = (model: Model, object: Entity): boolean =>
  ['IfcSlab', 'IfcRoof', 'IfcCovering', 'IfcPlate', 'IfcFooting'].some(kind => model.is(object, kind));

/** Whether an element is one a person sees and works with: an opening, a grid or a mark is not. */
export const isShown = (model: Model, object: Entity): boolean =>
  model.is(object, 'IfcSpace') ||
  (model.is(object, 'IfcElement') && !model.is(object, 'IfcFeatureElement') && !model.is(object, 'IfcVirtualElement'));

const kept = new WeakMap<Model, Map<string, Element>>();
/** An element with its measures, as the file has it now. */
export function elementOf(model: Model, object: Entity): Element {
  const storey = storeyOf(model, object);
  const base = heightOf(model, storey);
  const read =
    (model.is(object, 'IfcWall') ? wall(model, object, base) : undefined) ??
    (model.is(object, 'IfcDoor') || model.is(object, 'IfcWindow') ? filling(model, object) : undefined) ??
    (model.is(object, 'IfcRoof') ? gable(model, object, base) : undefined) ??
    (model.is(object, 'IfcStair') || model.is(object, 'IfcStairFlight') ? stair(model, object, base) : undefined) ??
    (model.is(object, 'IfcBeam') || model.is(object, 'IfcMember') ? beam(model, object, base) : undefined) ??
    upright(model, object, base) ??
    free(model, object, base);
  const of = typeOf(model, object);
  return {
    id: object.id,
    type: object.type,
    name: model.words(object, 'Name'),
    ...read,
    ...(storey && !model.is(storey, 'IfcProject') ? { storey: storey.id } : {}),
    ...(of ? { of: of.id } : {}),
  };
}
function free(model: Model, object: Entity, base: number): Read {
  const at = frameOf(model, object);
  const hosted = hostOf(model, object);
  return {
    made: 'free',
    dims: { Base: round(at.o[2] - base) },
    sets: ['Base'],
    at: at.o,
    turn: turnOf(at.x),
    ...(hosted ? { host: hosted.id } : {}),
  };
}
/** The elements of a model that is only looked at, each read once. */
export function elementsOf(model: Model): readonly Element[] {
  let known = kept.get(model);
  if (!known) {
    known = new Map(
      [...model.all('IfcElement'), ...model.all('IfcSpace')]
        .filter(one => isShown(model, one))
        .map(one => [one.id, elementOf(model, one)]),
    );
    kept.set(model, known);
  }
  return [...known.values()];
}
export const elementIn = (model: Model, id: string): Element | undefined => {
  elementsOf(model);
  return kept.get(model)?.get(id);
};
/** The storeys of a model from the lowest up, each with its height above zero and up to the next one. */
export function storeysOf(model: Model): Array<{ id: string; name: string; elevation: number; height: number }> {
  const all = model
    .all('IfcBuildingStorey')
    .map(one => ({ id: one.id, name: model.words(one, 'Name') || 'Storey', elevation: heightOf(model, one) }))
    .sort((a, b) => a.elevation - b.elevation);
  return all.map((one, at) => {
    const next = all.slice(at + 1).find(other => other.elevation > one.elevation + 1e-6);
    const under = all
      .slice(0, at)
      .filter(other => other.elevation < one.elevation - 1e-6)
      .at(-1);
    /* the highest storey is as high as the one below it, or three meters where it is the only one */
    const height = next ? next.elevation - one.elevation : under ? one.elevation - under.elevation : 3;
    return { ...one, height: round(height) };
  });
}

/** The corners of an element seen from above, for a plan; the outline around its shape where it has no measures. */
export type Plan = ReadonlyArray<readonly Vec2[]>;
export const missedOf = (shape: Shape): readonly string[] => shape.missed;

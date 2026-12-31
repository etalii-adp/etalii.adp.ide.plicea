/* Where an element belongs and how it stands: its storey, the wall it fills an opening of, and the frame of a wall. */
import { curvePoints } from './curves';
import type { Entity, Model } from '../model';
import { frameOf } from './placing';
import { placeOf } from './shapes';
import { boundsOf, extruded } from './solids';
import { unitsOf } from '../schema/units';
import { placedAt, seenFrom, times, turnedBy, type Placement, type Vec2, type Vec3 } from './vectors';
import { solidsOf } from '../write';

export const DEGREES = 180 / Math.PI;
export const near = (a: number, b: number, by = 1e-4): boolean => Math.abs(a - b) < by;
export const isUp = (v: Vec3): boolean => v[2] > 0.99999;
export const round = (value: number): number => Math.round(value * 1e6) / 1e6 || 0;
export const flatFrame = (o: Vec3, turn: number): Placement => {
  const [c, s] = [Math.cos(turn / DEGREES), Math.sin(turn / DEGREES)];
  return { x: [c, s, 0], y: [-s, c, 0], z: [0, 0, 1], o };
};
export const turnOf = (v: Vec3): number => round(Math.atan2(v[1], v[0]) * DEGREES);
/** The storey an element stands on, or whatever else of the building it is placed in. */
export function storeyOf(model: Model, object: Entity, deep = 0): Entity | undefined {
  const placed = model
    .usersOf(object.id, 'IfcRelContainedInSpatialStructure')
    .find(one => model.many(one, 'RelatedElements').includes(object));
  const around =
    model.one(placed, 'RelatingStructure') ??
    model.one(
      model.usersOf(object.id, 'IfcRelAggregates').find(one => model.many(one, 'RelatedObjects').includes(object)),
      'RelatingObject',
    );
  if (around) {
    return around.type === 'IfcBuildingStorey' || deep > 10 || model.is(around, 'IfcProject')
      ? around
      : model.is(around, 'IfcSpatialStructureElement') && placed
        ? around
        : (storeyOf(model, around, deep + 1) ?? around);
  }
  const host = hostOf(model, object);
  return host && deep < 10 ? storeyOf(model, host, deep + 1) : undefined;
}
/** The opening a door or a window fills. */
export const openingOf = (model: Model, object: Entity): Entity | undefined =>
  model.one(
    model.usersOf(object.id, 'IfcRelFillsElement').find(one => model.one(one, 'RelatedBuildingElement') === object),
    'RelatingOpeningElement',
  );
/** The element an opening is cut out of. */
export const cutOf = (model: Model, opening: Entity | undefined): Entity | undefined =>
  opening &&
  model.one(
    model.usersOf(opening.id, 'IfcRelVoidsElement').find(one => model.one(one, 'RelatedOpeningElement') === opening),
    'RelatingBuildingElement',
  );
/** The wall a door or a window is in. */
export const hostOf = (model: Model, object: Entity): Entity | undefined => cutOf(model, openingOf(model, object));
/** The openings of an element, each with what fills it. */
export const openingsOf = (model: Model, object: Entity): Array<{ opening: Entity; filled: Entity[] }> =>
  model
    .usersOf(object.id, 'IfcRelVoidsElement')
    .filter(one => model.one(one, 'RelatingBuildingElement') === object)
    .flatMap(one => {
      const opening = model.one(one, 'RelatedOpeningElement');
      return opening
        ? [
            {
              opening,
              filled: model
                .usersOf(opening.id, 'IfcRelFillsElement')
                .flatMap(fills => model.one(fills, 'RelatedBuildingElement') ?? []),
            },
          ]
        : [];
    });
/** How high something stands, in meters: the elevation of a storey as its placement has it. */
export const heightOf = (model: Model, object: Entity | undefined): number =>
  object ? round(placeOf(model, model.one(object, 'ObjectPlacement')).o[2] * unitsOf(model).length) : 0;
/** The frame a wall is measured in: its origin at the start of its line, x along the line. Where its thickness lies
    beside the line comes with it. */
export interface WallFrame {
  readonly frame: Placement;
  readonly length: number;
  readonly from: number;
  readonly to: number;
  readonly height: number;
}
/** The line, the thickness and the height of a wall whose body is one upright solid. */
export function wallFrame(model: Model, wall: Entity): WallFrame | undefined {
  const [solid, more] = solidsOf(model, wall) ?? [];
  const at = frameOf(model, wall);
  if (!solid || more || solid.holes.length || !isUp(solid.way) || !isUp(solid.at.z) || !isUp(at.z)) {
    return undefined;
  }
  const by = unitsOf(model).length;
  const axis = model
    .many(model.one(wall, 'Representation'), 'Representations')
    .find(one => model.words(one, 'RepresentationIdentifier') === 'Axis');
  const line = curvePoints(model, model.many(axis, 'Items')[0]);
  const corners = solid.outer.map(([x, y]) => placedAt(solid.at, [x, y, 0]));
  let [a, b]: [Vec3 | undefined, Vec3 | undefined] = [undefined, undefined];
  if (line?.length === 2) {
    [a, b] = line.map(p => times(p, by));
  }
  if (!a || !b || near(Math.hypot(b[0] - a[0], b[1] - a[1]), 0)) {
    /* without a line, the middle of its longer side is one */
    const box = boundsOf([corners]);
    if (!box) {
      return undefined;
    }
    const [w, h] = [box.most[0] - box.least[0], box.most[1] - box.least[1]];
    const [x, y] = [(box.least[0] + box.most[0]) / 2, (box.least[1] + box.most[1]) / 2];
    [a, b] =
      w >= h
        ? [
            [box.least[0], y, 0],
            [box.most[0], y, 0],
          ]
        : [
            [x, box.least[1], 0],
            [x, box.most[1], 0],
          ];
  }
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const way: Vec3 = [(b[0] - a[0]) / length, (b[1] - a[1]) / length, 0];
  const base = solid.at.o[2];
  const local: Placement = { x: way, y: [-way[1], way[0], 0], z: [0, 0, 1], o: [a[0], a[1], base] };
  const across = corners.map(p => seenFrom(local, p)[1]);
  const frame: Placement = {
    x: turnedBy(at, local.x),
    y: turnedBy(at, local.y),
    z: [0, 0, 1],
    o: placedAt(at, local.o),
  };
  return {
    frame,
    length: round(length),
    from: round(Math.min(...across)),
    to: round(Math.max(...across)),
    height: round(solid.depth),
  };
}
export const inPlan = (at: Placement, [x, y]: Vec2): Vec2 => {
  const p = placedAt(at, [x, y, 0]);
  return [round(p[0]), round(p[1])];
};
/** The box of an opening in the frame of its wall: how far along, how wide, how high above the foot and how high. */
export function openingBox(
  model: Model,
  opening: Entity,
  frame: Placement,
): { offset: number; width: number; sill: number; height: number } | undefined {
  const solids = solidsOf(model, opening);
  const at = frameOf(model, opening);
  const box = boundsOf(
    (solids ?? []).flatMap(one =>
      extruded({ outer: one.outer, holes: [] }, one.at, one.way, one.depth).map(face =>
        face.map(p => seenFrom(frame, placedAt(at, p))),
      ),
    ),
  );
  return (
    box && {
      offset: round(box.least[0]),
      width: round(box.most[0] - box.least[0]),
      sill: round(box.least[2]),
      height: round(box.most[2] - box.least[2]),
    }
  );
}
/* a frame and what is in it, as the tool makes doors and windows: their size can be changed */
export const isFitted = (model: Model, object: Entity): boolean => {
  const solids = solidsOf(model, object);
  return solids?.length === 2;
};
/** The placement of a profile that is seen from the side: its x and y are two directions of the element. */
export const sideways = (o: Vec3, x: Vec3, y: Vec3): Placement => ({
  x,
  y,
  z: [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]],
  o,
});

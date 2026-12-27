/* The curves and the profiles of a file as points and outlines, in the units of the file: a line, a circle or an ellipse
   and what is cut out of one, curves made of others, and the profiles a solid is drawn along. */
import type { Entity, Model } from './model';
import { unitsOf } from './units';
import { isList, isRef, isTyped, type Value } from './values';
import {
  add,
  areaOf,
  distinct,
  IDENTITY,
  placedAt,
  placementOf,
  times,
  type Placement,
  type Vec2,
  type Vec3,
} from './vectors';
import type { Outline } from './solids';

/* how many pieces a whole circle is drawn with */
const ROUND = 32;
const TURN = Math.PI * 2;

export const pointOf = (model: Model, entity: Entity | undefined): Vec3 => {
  const [x = 0, y = 0, z = 0] = model.numbers(entity, 'Coordinates');
  return [x, y, z];
};
const directionOf = (model: Model, entity: Entity | undefined): Vec3 | undefined => {
  const [x = 0, y = 0, z = 0] = model.numbers(entity, 'DirectionRatios');
  return entity ? [x, y, z] : undefined;
};
export { directionOf };
/** The placement an IfcAxis2Placement or an IfcAxis1Placement says; the plain one where there is none. */
export function axesOf(model: Model, entity: Entity | undefined): Placement {
  if (!entity) {
    return IDENTITY;
  }
  const at = pointOf(model, model.one(entity, 'Location'));
  const reference = directionOf(model, model.one(entity, 'RefDirection'));
  return entity.type === 'IfcAxis2Placement2D'
    ? placementOf(at, [0, 0, 1], reference ?? [1, 0, 0])
    : placementOf(at, directionOf(model, model.one(entity, 'Axis')), reference);
}

/* points of an ellipse, from one angle to another */
const arc = (at: Placement, a: number, b: number, from: number, to: number): Vec3[] => {
  const pieces = Math.max(2, Math.ceil((Math.abs(to - from) / TURN) * ROUND));
  return Array.from({ length: pieces + 1 }, (_one, index) => {
    const angle = from + ((to - from) * index) / pieces;
    return placedAt(at, [a * Math.cos(angle), b * Math.sin(angle), 0]);
  });
};
/* an arc through three points of a plane */
function through(a: Vec3, b: Vec3, c: Vec3): Vec3[] {
  const d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]));
  if (Math.abs(d) < 1e-12) {
    return [a, b, c];
  }
  const [aa, bb, cc] = [a, b, c].map(p => p[0] ** 2 + p[1] ** 2);
  const x = ((aa ?? 0) * (b[1] - c[1]) + (bb ?? 0) * (c[1] - a[1]) + (cc ?? 0) * (a[1] - b[1])) / d;
  const y = ((aa ?? 0) * (c[0] - b[0]) + (bb ?? 0) * (a[0] - c[0]) + (cc ?? 0) * (b[0] - a[0])) / d;
  const [from, mid, to] = [a, b, c].map(p => Math.atan2(p[1] - y, p[0] - x));
  const after = (angle: number, base: number): number => (((angle - base) % TURN) + TURN) % TURN;
  const [start = 0, middle = 0, end = 0] = [from, mid, to];
  const whole = after(end, start);
  const forward = after(middle, start) <= whole;
  const radius = Math.hypot(a[0] - x, a[1] - y);
  return arc({ ...IDENTITY, o: [x, y, a[2]] }, radius, radius, start, start + (forward ? whole : whole - TURN));
}

/** The points a curve runs through; nothing for a curve that is not drawn here. */
export function curvePoints(model: Model, curve: Entity | undefined): Vec3[] | undefined {
  switch (curve?.type) {
    case 'IfcPolyline':
    case 'IfcPolyLoop':
      return model.many(curve, curve.type === 'IfcPolyline' ? 'Points' : 'Polygon').map(one => pointOf(model, one));
    case 'IfcCircle': {
      const radius = model.number(curve, 'Radius') ?? 0;
      return arc(axesOf(model, model.one(curve, 'Position')), radius, radius, 0, TURN);
    }
    case 'IfcEllipse':
      return arc(
        axesOf(model, model.one(curve, 'Position')),
        model.number(curve, 'SemiAxis1') ?? 0,
        model.number(curve, 'SemiAxis2') ?? 0,
        0,
        TURN,
      );
    case 'IfcTrimmedCurve':
      return trimmed(model, curve);
    case 'IfcCompositeCurve':
    case 'IfcCompositeCurveOnSurface':
    case 'IfcBoundaryCurve':
    case 'IfcOuterBoundaryCurve':
    case 'Ifc2DCompositeCurve': {
      const all: Vec3[] = [];
      for (const segment of model.many(curve, 'Segments')) {
        const points = curvePoints(model, model.one(segment, 'ParentCurve'));
        if (!points) {
          return undefined;
        }
        all.push(...(model.value(segment, 'SameSense') === false ? points.reverse() : points));
      }
      return all;
    }
    case 'IfcIndexedPolyCurve':
      return indexed(model, curve);
    default:
      return undefined;
  }
}
function indexed(model: Model, curve: Entity): Vec3[] {
  const listed = model.value(model.one(curve, 'Points'), 'CoordList');
  const points = (isList(listed) ? listed : []).map((one): Vec3 => {
    const [x, y, z] = isList(one) ? one : [];
    return [Number(x ?? 0), Number(y ?? 0), Number(z ?? 0)];
  });
  const segments = model.value(curve, 'Segments');
  if (!isList(segments) || !segments.length) {
    return points;
  }
  return segments.flatMap((segment): Vec3[] => {
    const inside = isTyped(segment) ? segment.value : segment;
    const ids = isList(inside) ? inside.map(Number) : [];
    const run = ids.flatMap((id): Vec3[] => {
      const point = points[id - 1];
      return point ? [point] : [];
    });
    const [a, b, c] = run;
    return isTyped(segment) && segment.type === 'IfcArcIndex' && a && b && c ? through(a, b, c) : run;
  });
}
function trimmed(model: Model, curve: Entity): Vec3[] | undefined {
  const basis = model.one(curve, 'BasisCurve');
  const angle = unitsOf(model).angle;
  const trim = (name: string): { at?: number; point?: Vec3 } => {
    const said = model.value(curve, name);
    const list: readonly Value[] = isList(said) ? said : [said];
    const at = list.find(isTyped)?.value;
    const point = list.find(isRef);
    return {
      ...(typeof at === 'number' ? { at } : {}),
      ...(point ? { point: pointOf(model, model.get(point)) } : {}),
    };
  };
  const [from, to] = [trim('Trim1'), trim('Trim2')];
  const forward = model.value(curve, 'SenseAgreement') !== false;
  if (basis?.type === 'IfcLine') {
    const vector = model.one(basis, 'Dir');
    const start = pointOf(model, model.one(basis, 'Pnt'));
    const way = times(
      directionOf(model, model.one(vector, 'Orientation')) ?? [1, 0, 0],
      model.number(vector, 'Magnitude') ?? 1,
    );
    return [from, to].map(one => one.point ?? add(start, times(way, one.at ?? 0)));
  }
  if (basis?.type !== 'IfcCircle' && basis?.type !== 'IfcEllipse') {
    return undefined;
  }
  const at = axesOf(model, model.one(basis, 'Position'));
  const a = model.number(basis, basis.type === 'IfcCircle' ? 'Radius' : 'SemiAxis1') ?? 0;
  const b = basis.type === 'IfcCircle' ? a : (model.number(basis, 'SemiAxis2') ?? 0);
  const angleOf = (one: { at?: number; point?: Vec3 }): number => {
    if (one.at !== undefined || !one.point) {
      return (one.at ?? 0) * angle;
    }
    const d = [one.point[0] - at.o[0], one.point[1] - at.o[1], one.point[2] - at.o[2]] as const;
    const along = d[0] * at.x[0] + d[1] * at.x[1] + d[2] * at.x[2];
    const across = d[0] * at.y[0] + d[1] * at.y[1] + d[2] * at.y[2];
    return Math.atan2(across / (b || 1), along / (a || 1));
  };
  const start = angleOf(from);
  let end = angleOf(to);
  if (forward && end <= start) {
    end += TURN;
  } else if (!forward && end >= start) {
    end -= TURN;
  }
  return arc(at, a, b, start, end);
}

/* ---- profiles ---- */

const flat = (points: readonly Vec3[]): Vec2[] => distinct(points.map(([x, y]): Vec2 => [x, y]));
const box = (width: number, height: number): Vec2[] => [
  [-width / 2, -height / 2],
  [width / 2, -height / 2],
  [width / 2, height / 2],
  [-width / 2, height / 2],
];
const round = (a: number, b = a): Vec2[] => flat(arc(IDENTITY, a, b, 0, TURN));

/** The outlines of a profile, in the plane it is drawn in; nothing for one that is not drawn here. */
export function outlinesOf(model: Model, profile: Entity | undefined): Outline[] | undefined {
  if (!profile) {
    return undefined;
  }
  const n = (name: string): number => model.number(profile, name) ?? 0;
  const at = model.is(profile, 'IfcParameterizedProfileDef') ? axesOf(model, model.one(profile, 'Position')) : IDENTITY;
  const moved = (points: readonly Vec2[]): Vec2[] => flat(points.map(([x, y]) => placedAt(at, [x, y, 0])));
  const one = (outer: readonly Vec2[], ...holes: ReadonlyArray<readonly Vec2[]>): Outline[] => [
    { outer: moved(outer), holes: holes.map(moved) },
  ];
  switch (profile.type) {
    case 'IfcRectangleProfileDef':
    case 'IfcRoundedRectangleProfileDef':
      return one(box(n('XDim'), n('YDim')));
    case 'IfcRectangleHollowProfileDef': {
      const wall = n('WallThickness') * 2;
      return one(box(n('XDim'), n('YDim')), box(n('XDim') - wall, n('YDim') - wall));
    }
    case 'IfcTrapeziumProfileDef': {
      const [bottom, top, height, shift] = [n('BottomXDim'), n('TopXDim'), n('YDim'), n('TopXOffset')];
      return one([
        [-bottom / 2, -height / 2],
        [bottom / 2, -height / 2],
        [-bottom / 2 + shift + top, height / 2],
        [-bottom / 2 + shift, height / 2],
      ]);
    }
    case 'IfcCircleProfileDef':
      return one(round(n('Radius')));
    case 'IfcCircleHollowProfileDef':
      return one(round(n('Radius')), round(n('Radius') - n('WallThickness')));
    case 'IfcEllipseProfileDef':
      return one(round(n('SemiAxis1'), n('SemiAxis2')));
    case 'IfcIShapeProfileDef':
    case 'IfcAsymmetricIShapeProfileDef': {
      const [low, high] =
        profile.type === 'IfcIShapeProfileDef'
          ? [n('OverallWidth') / 2, n('OverallWidth') / 2]
          : [(n('BottomFlangeWidth') || n('OverallWidth')) / 2, n('TopFlangeWidth') / 2];
      const [h, w] = [n('OverallDepth') / 2, n('WebThickness') / 2];
      const f = n('FlangeThickness') || n('BottomFlangeThickness');
      const t = n('TopFlangeThickness') || f;
      return one([
        [-low, -h],
        [low, -h],
        [low, -h + f],
        [w, -h + f],
        [w, h - t],
        [high, h - t],
        [high, h],
        [-high, h],
        [-high, h - t],
        [-w, h - t],
        [-w, -h + f],
        [-low, -h + f],
      ]);
    }
    case 'IfcLShapeProfileDef': {
      const [d, w, t] = [n('Depth') / 2, (n('Width') || n('Depth')) / 2, n('Thickness')];
      return one([
        [-w, -d],
        [w, -d],
        [w, -d + t],
        [-w + t, -d + t],
        [-w + t, d],
        [-w, d],
      ]);
    }
    case 'IfcTShapeProfileDef': {
      const [d, w, b, f] = [n('Depth') / 2, n('FlangeWidth') / 2, n('WebThickness') / 2, n('FlangeThickness')];
      return one([
        [-b, -d],
        [b, -d],
        [b, d - f],
        [w, d - f],
        [w, d],
        [-w, d],
        [-w, d - f],
        [-b, d - f],
      ]);
    }
    case 'IfcUShapeProfileDef': {
      const [d, w, b, f] = [n('Depth') / 2, n('FlangeWidth') / 2, n('WebThickness'), n('FlangeThickness')];
      return one([
        [-w, -d],
        [w, -d],
        [w, -d + f],
        [-w + b, -d + f],
        [-w + b, d - f],
        [w, d - f],
        [w, d],
        [-w, d],
      ]);
    }
    case 'IfcCShapeProfileDef': {
      const [d, w, t, g] = [n('Depth') / 2, n('Width') / 2, n('WallThickness'), n('Girth')];
      return one([
        [-w, -d],
        [w, -d],
        [w, -d + g],
        [w - t, -d + g],
        [w - t, -d + t],
        [-w + t, -d + t],
        [-w + t, d - t],
        [w - t, d - t],
        [w - t, d - g],
        [w, d - g],
        [w, d],
        [-w, d],
      ]);
    }
    case 'IfcZShapeProfileDef': {
      const [d, w, b, f] = [n('Depth') / 2, n('FlangeWidth'), n('WebThickness') / 2, n('FlangeThickness')];
      return one([
        [-b, -d],
        [w - b, -d],
        [w - b, -d + f],
        [b, -d + f],
        [b, d],
        [b - w, d],
        [b - w, d - f],
        [-b, d - f],
      ]);
    }
    case 'IfcArbitraryClosedProfileDef':
    case 'IfcArbitraryProfileDefWithVoids': {
      const outer = curvePoints(model, model.one(profile, 'OuterCurve'));
      const holes = model.many(profile, 'InnerCurves').map(curve => curvePoints(model, curve) ?? []);
      return outer ? [{ outer: flat(outer), holes: holes.map(flat) }] : undefined;
    }
    case 'IfcCompositeProfileDef': {
      const parts = model.many(profile, 'Profiles').map(part => outlinesOf(model, part));
      return parts.every(part => part !== undefined) ? parts.flat() : undefined;
    }
    case 'IfcDerivedProfileDef':
    case 'IfcMirroredProfileDef': {
      const parts = outlinesOf(model, model.one(profile, 'ParentProfile'));
      const by = operatorOf(model, model.one(profile, 'Operator'));
      const move = (points: readonly Vec2[]): Vec2[] => flat(points.map(([x, y]) => placedAt(by, [x, y, 0])));
      return profile.type === 'IfcDerivedProfileDef'
        ? parts?.map(part => ({ outer: move(part.outer), holes: part.holes.map(move) }))
        : parts?.map(part => ({
            outer: part.outer.map(([x, y]): Vec2 => [-x, y]),
            holes: part.holes.map(hole => hole.map(([x, y]): Vec2 => [-x, y])),
          }));
    }
    default:
      return undefined;
  }
}
/** How an IfcCartesianTransformationOperator moves, turns and scales, as a placement whose axes have its scale. */
export function operatorOf(model: Model, operator: Entity | undefined): Placement {
  if (!operator) {
    return IDENTITY;
  }
  const flatOne = operator.type.includes('2D');
  const at = placementOf(
    pointOf(model, model.one(operator, 'LocalOrigin')),
    flatOne ? [0, 0, 1] : directionOf(model, model.one(operator, 'Axis3')),
    directionOf(model, model.one(operator, 'Axis1')),
  );
  const x = model.number(operator, 'Scale') ?? 1;
  const y = model.number(operator, 'Scale2') ?? x;
  const z = model.number(operator, 'Scale3') ?? x;
  /* a second axis that points the other way mirrors */
  const second = directionOf(model, model.one(operator, 'Axis2'));
  const mirrored = second && second[0] * at.y[0] + second[1] * at.y[1] + second[2] * at.y[2] < 0 ? -1 : 1;
  return { x: times(at.x, x), y: times(at.y, y * mirrored), z: times(at.z, z), o: at.o };
}
/** The area of some outlines, their holes taken off. */
export const outlineArea = (outlines: readonly Outline[]): number =>
  outlines.reduce(
    (sum, one) =>
      sum + Math.abs(areaOf(one.outer)) - one.holes.reduce((holes, hole) => holes + Math.abs(areaOf(hole)), 0),
    0,
  );

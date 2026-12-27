/* What an element of a file looks like: the faces of its Body, in metres and where it stands, with the colour each part
   has, and with the holes its openings cut. Shapes that are not drawn here (surfaces of splines, mostly) are told apart,
   so that the page can say what is missing. */
import { axesOf, curvePoints, directionOf, operatorOf, outlinesOf, pointOf } from './curves';
import type { Entity, Model } from './model';
import { boundsOf, extruded, flatFaces, isCuttable, shared, taken, type Face } from './solids';
import { unitsOf } from './units';
import { isList, plainNumbers } from './values';
import { add, cross, dot, IDENTITY, less, placedAt, times, unit, within, type Placement, type Vec3 } from './vectors';

export interface Look {
  /** three shares from 0 to 1 */
  readonly colour: Vec3;
  /** 0 is solid, 1 is not to be seen */
  readonly clear: number;
}
export interface Part {
  readonly faces: readonly Face[];
  readonly look?: Look;
}
export interface Shape {
  readonly parts: readonly Part[];
  /** the kinds of shape that are not drawn, as IfcAdvancedBrep */
  readonly missed: readonly string[];
}

/* ---- where things stand ---- */

/** The placement of an element in the model, in the units of the file, by what it is placed relative to. */
export function placeOf(model: Model, placement: Entity | undefined, deep = 0): Placement {
  if (placement?.type !== 'IfcLocalPlacement' || deep > 50) {
    return IDENTITY;
  }
  const own = axesOf(model, model.one(placement, 'RelativePlacement'));
  const around = model.one(placement, 'PlacementRelTo');
  return around ? within(placeOf(model, around, deep + 1), own) : own;
}

/* ---- colours ---- */

function lookOfStyles(model: Model, styles: readonly Entity[]): Look | undefined {
  for (const style of styles) {
    if (style.type === 'IfcPresentationStyleAssignment') {
      const inner = lookOfStyles(model, model.many(style, 'Styles'));
      if (inner) {
        return inner;
      }
    }
    if (style.type === 'IfcSurfaceStyle') {
      const shading = model.many(style, 'Styles').find(one => model.is(one, 'IfcSurfaceStyleShading'));
      const colour = model.one(shading, 'SurfaceColour');
      if (shading && colour) {
        return {
          colour: [
            model.number(colour, 'Red') ?? 0.8,
            model.number(colour, 'Green') ?? 0.8,
            model.number(colour, 'Blue') ?? 0.8,
          ],
          clear: model.number(shading, 'Transparency') ?? 0,
        };
      }
    }
  }
  return undefined;
}
/** The style of an item of a shape. */
const lookOfItem = (model: Model, item: Entity): Look | undefined =>
  lookOfStyles(
    model,
    model.usersOf(item.id, 'IfcStyledItem').flatMap(one => model.many(one, 'Styles')),
  );
/** The materials an element has, itself or by its type. */
export function materialsOf(model: Model, object: Entity | undefined): Entity[] {
  if (!object) {
    return [];
  }
  const found = model
    .usersOf(object.id, 'IfcRelAssociatesMaterial')
    .filter(one => model.many(one, 'RelatedObjects').includes(object))
    .flatMap(one => materialsIn(model, model.one(one, 'RelatingMaterial')));
  return found.length ? found : materialsOf(model, typeOf(model, object));
}
function materialsIn(model: Model, said: Entity | undefined): Entity[] {
  switch (said?.type) {
    case 'IfcMaterial':
      return [said];
    case 'IfcMaterialLayerSetUsage':
      return materialsIn(model, model.one(said, 'ForLayerSet'));
    case 'IfcMaterialProfileSetUsage':
      return materialsIn(model, model.one(said, 'ForProfileSet'));
    case 'IfcMaterialLayerSet':
      return model.many(said, 'MaterialLayers').flatMap(one => model.one(one, 'Material') ?? []);
    case 'IfcMaterialProfileSet':
      return model.many(said, 'MaterialProfiles').flatMap(one => model.one(one, 'Material') ?? []);
    case 'IfcMaterialConstituentSet':
      return model.many(said, 'MaterialConstituents').flatMap(one => model.one(one, 'Material') ?? []);
    case 'IfcMaterialList':
      return model.many(said, 'Materials');
    default:
      return [];
  }
}
/** The colour of a material, where the file says one. */
export function lookOfMaterial(model: Model, material: Entity | undefined): Look | undefined {
  if (!material) {
    return undefined;
  }
  const items = model
    .usersOf(material.id, 'IfcMaterialDefinitionRepresentation')
    .flatMap(one => model.many(one, 'Representations'))
    .flatMap(one => model.many(one, 'Items'));
  return lookOfStyles(
    model,
    items.flatMap(one => model.many(one, 'Styles')),
  );
}
/** The type an element is an occurrence of. */
export const typeOf = (model: Model, object: Entity): Entity | undefined => {
  const relation = model
    .usersOf(object.id, 'IfcRelDefinesByType')
    .find(one => model.many(one, 'RelatedObjects').includes(object));
  return model.one(relation, 'RelatingType');
};

/* ---- shapes ---- */

interface Work {
  readonly model: Model;
  readonly missed: Set<string>;
}
const moved = (faces: readonly Face[], at: Placement): Face[] => {
  const mirrored = dot(cross(at.x, at.y), at.z) < 0;
  return faces.map(face => {
    const points = face.map(p => placedAt(at, p));
    return mirrored ? points.reverse() : points;
  });
};
const triples = (model: Model, entity: Entity | undefined, attribute: string): number[][] => {
  const list = model.value(entity, attribute);
  return isList(list) ? list.map(plainNumbers) : [];
};

/* the faces of a face of a shell, by the loops around it */
function facesOf(work: Work, face: Entity): Face[] {
  const { model } = work;
  let outer: Vec3[] = [];
  const holes: Vec3[][] = [];
  for (const bound of model.many(face, 'Bounds')) {
    const loop = model.one(bound, 'Bound');
    let points: Vec3[] = [];
    if (loop?.type === 'IfcPolyLoop') {
      points = curvePoints(model, loop) ?? [];
    } else if (loop?.type === 'IfcEdgeLoop') {
      for (const oriented of model.many(loop, 'EdgeList')) {
        const edge = model.one(oriented, 'EdgeElement');
        const forward = model.value(oriented, 'Orientation') !== false;
        const vertex = model.one(edge, forward ? 'EdgeStart' : 'EdgeEnd');
        points.push(pointOf(model, model.one(vertex, 'VertexGeometry')));
      }
    }
    if (model.value(bound, 'Orientation') === false) {
      points.reverse();
    }
    if (bound.type === 'IfcFaceOuterBound' || (!outer.length && model.many(face, 'Bounds').length === 1)) {
      outer = points;
    } else {
      holes.push(points);
    }
  }
  if (!outer.length) {
    outer = holes.shift() ?? [];
  }
  return outer.length > 2 ? flatFaces(outer, holes) : [];
}
const shellFaces = (work: Work, shell: Entity | undefined): Face[] =>
  work.model.many(shell, 'CfsFaces').flatMap(face => facesOf(work, face));

/* a profile turned around an axis */
function revolved(work: Work, item: Entity): Face[] {
  const { model } = work;
  const outlines = outlinesOf(model, model.one(item, 'SweptArea')) ?? [];
  const axis = model.one(item, 'Axis');
  const at = axesOf(model, model.one(item, 'Position'));
  const o = pointOf(model, model.one(axis, 'Location'));
  const way = unit(directionOf(model, model.one(axis, 'Axis')) ?? [0, 1, 0]);
  const angle = (model.number(item, 'Angle') ?? 0) * unitsOf(model).angle;
  const pieces = Math.max(2, Math.ceil((Math.abs(angle) / (Math.PI * 2)) * 32));
  const turned = ([x, y]: readonly [number, number], step: number): Vec3 => {
    const by = (angle * step) / pieces;
    const p = less([x, y, 0], o);
    const along = times(way, dot(way, p));
    const off = less(p, along);
    return add(o, add(along, add(times(off, Math.cos(by)), times(cross(way, off), Math.sin(by)))));
  };
  const faces: Face[] = [];
  for (const { outer, holes } of outlines) {
    for (const ring of [outer, ...holes]) {
      ring.forEach((a, index) => {
        const b = ring[(index + 1) % ring.length] ?? a;
        for (let step = 0; step < pieces; step++) {
          faces.push([turned(a, step), turned(b, step), turned(b, step + 1), turned(a, step + 1)]);
        }
      });
    }
    if (Math.abs(angle) < Math.PI * 2 - 1e-6) {
      const cap = (step: number): Face[] =>
        flatFaces(
          outer.map(p => turned(p, step)),
          holes.map(hole => hole.map(p => turned(p, step))),
        );
      faces.push(...cap(0).map(face => [...face].reverse()), ...cap(pieces));
    }
  }
  return moved(faces, at);
}
/* a round rod along a line */
function rod(work: Work, item: Entity): Face[] {
  const { model } = work;
  const line = curvePoints(model, model.one(item, 'Directrix')) ?? [];
  const radius = model.number(item, 'Radius') ?? 0;
  const faces: Face[] = [];
  const sides = 10;
  for (let at = 0; at + 1 < line.length; at++) {
    const [a, b] = [line[at], line[at + 1]];
    if (!a || !b) {
      continue;
    }
    const way = unit(less(b, a));
    const x = unit(cross(Math.abs(way[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], way));
    const y = cross(way, x);
    const ring = (o: Vec3): Vec3[] =>
      Array.from({ length: sides }, (_one, index) => {
        const by = (index / sides) * Math.PI * 2;
        return add(o, add(times(x, radius * Math.cos(by)), times(y, radius * Math.sin(by))));
      });
    const [from, to] = [ring(a), ring(b)];
    from.forEach((p, index) => {
      const next = (index + 1) % sides;
      faces.push([p, from[next] ?? p, to[next] ?? p, to[index] ?? p]);
    });
    faces.push([...from].reverse(), to);
  }
  return faces;
}
const boxFaces = (at: Placement, x: number, y: number, z: number): Face[] =>
  extruded(
    {
      outer: [
        [0, 0],
        [x, 0],
        [x, y],
        [0, y],
      ],
      holes: [],
    },
    at,
    [0, 0, 1],
    z,
  );
/* the solid shapes a tree of them is made of */
function primitive(work: Work, item: Entity): Face[] | undefined {
  const { model } = work;
  const at = axesOf(model, model.one(item, 'Position'));
  const n = (name: string): number => model.number(item, name) ?? 0;
  const ring = (radius: number, z: number): Vec3[] =>
    Array.from({ length: 24 }, (_one, index) => {
      const by = (index / 24) * Math.PI * 2;
      return [radius * Math.cos(by), radius * Math.sin(by), z];
    });
  const sides = (low: readonly Vec3[], high: readonly Vec3[]): Face[] =>
    low.map((p, index) => {
      const next = (index + 1) % low.length;
      return [p, low[next] ?? p, high[next] ?? p, high[index] ?? p];
    });
  switch (item.type) {
    case 'IfcBlock':
      return boxFaces(at, n('XLength'), n('YLength'), n('ZLength'));
    case 'IfcRightCircularCylinder': {
      const [low, high] = [ring(n('Radius'), 0), ring(n('Radius'), n('Height'))];
      return moved([...sides(low, high), [...low].reverse(), high], at);
    }
    case 'IfcRightCircularCone': {
      const low = ring(n('BottomRadius'), 0);
      const top: Vec3 = [0, 0, n('Height')];
      return moved([...low.map((p, index): Face => [p, low[(index + 1) % 24] ?? p, top]), [...low].reverse()], at);
    }
    case 'IfcRectangularPyramid': {
      const [x, y] = [n('XLength'), n('YLength')];
      const low: Vec3[] = [
        [0, 0, 0],
        [x, 0, 0],
        [x, y, 0],
        [0, y, 0],
      ];
      const top: Vec3 = [x / 2, y / 2, n('Height')];
      return moved([...low.map((p, index): Face => [p, low[(index + 1) % 4] ?? p, top]), [...low].reverse()], at);
    }
    case 'IfcSphere': {
      const rings = Array.from({ length: 13 }, (_one, index) => {
        const by = (index / 12) * Math.PI - Math.PI / 2;
        return ring(Math.max(1e-6, n('Radius') * Math.cos(by)), n('Radius') * Math.sin(by));
      });
      return moved(
        rings.slice(1).flatMap((high, index) => sides(rings[index] ?? high, high)),
        at,
      );
    }
    default:
      return undefined;
  }
}
/* the half of space on one side of a plane, as a box large enough to hold what it cuts */
function half(work: Work, item: Entity, around: readonly Face[]): Face[] {
  const { model } = work;
  const plane = axesOf(model, model.one(model.one(item, 'BaseSurface'), 'Position'));
  const bounds = boundsOf(around);
  if (!bounds) {
    return [];
  }
  const size = Math.hypot(...less(bounds.most, bounds.least)) * 2 + Math.hypot(...less(plane.o, bounds.least));
  /* the side the normal points away from, where the flag agrees */
  const below = model.value(item, 'AgreementFlag') !== false;
  const at: Placement = below ? { ...plane, y: times(plane.y, -1), z: times(plane.z, -1) } : plane;
  const corner = placedAt(at, [-size, -size, 0]);
  const whole = boxFaces({ ...at, o: corner }, size * 2, size * 2, size * 2);
  if (item.type !== 'IfcPolygonalBoundedHalfSpace') {
    return whole;
  }
  const edge = curvePoints(model, model.one(item, 'PolygonalBoundary')) ?? [];
  const from = axesOf(model, model.one(item, 'Position'));
  const outline = { outer: edge.map(([x, y]): [number, number] => [x, y]), holes: [] };
  return shared(extruded(outline, { ...from, o: placedAt(from, [0, 0, -size]) }, [0, 0, 1], size * 2), whole);
}
function booleanFaces(work: Work, item: Entity): Face[] {
  const { model } = work;
  const first = itemFaces(work, model.one(item, 'FirstOperand')) ?? [];
  const second = model.one(item, 'SecondOperand');
  const other =
    second && model.is(second, 'IfcHalfSpaceSolid') ? half(work, second, first) : (itemFaces(work, second) ?? []);
  const operator = model.value(item, 'Operator');
  const does = typeof operator === 'object' && operator !== null && 'word' in operator ? operator.word : 'DIFFERENCE';
  if (does === 'UNION') {
    return [...first, ...other];
  }
  if (!isCuttable(first, other)) {
    work.missed.add('the cuts of a solid of very many faces');
    return first;
  }
  return does === 'INTERSECTION' ? shared(first, other) : taken(first, other);
}
/* the faces of one item of a shape, in the units of the file and where the item stands in its element */
function itemFaces(work: Work, item: Entity | undefined): Face[] | undefined {
  const { model } = work;
  if (!item) {
    return undefined;
  }
  switch (item.type) {
    case 'IfcExtrudedAreaSolid':
    case 'IfcExtrudedAreaSolidTapered': {
      const outlines = outlinesOf(model, model.one(item, 'SweptArea'));
      const way = directionOf(model, model.one(item, 'ExtrudedDirection')) ?? [0, 0, 1];
      const at = axesOf(model, model.one(item, 'Position'));
      const depth = model.number(item, 'Depth') ?? 0;
      return outlines?.flatMap(outline => extruded(outline, at, way, depth));
    }
    case 'IfcRevolvedAreaSolid':
      return revolved(work, item);
    case 'IfcSweptDiskSolid':
    case 'IfcSweptDiskSolidPolygonal':
      return rod(work, item);
    case 'IfcFacetedBrep':
    case 'IfcFacetedBrepWithVoids':
    case 'IfcAdvancedBrep':
    case 'IfcAdvancedBrepWithVoids': {
      if (item.type.startsWith('IfcAdvanced')) {
        work.missed.add('the curved faces of an IfcAdvancedBrep, which are drawn flat');
      }
      return [
        ...shellFaces(work, model.one(item, 'Outer')),
        ...model.many(item, 'Voids').flatMap(one => shellFaces(work, one)),
      ];
    }
    case 'IfcFaceBasedSurfaceModel':
      return model.many(item, 'FbsmFaces').flatMap(one => shellFaces(work, one));
    case 'IfcShellBasedSurfaceModel':
      return model.many(item, 'SbsmBoundary').flatMap(one => shellFaces(work, one));
    case 'IfcTriangulatedFaceSet':
    case 'IfcTriangulatedIrregularNetwork': {
      const points = triples(model, model.one(item, 'Coordinates'), 'CoordList');
      const by = plainNumbers(model.value(item, 'PnIndex'));
      return triples(model, item, 'CoordIndex').map(three =>
        three.map((at): Vec3 => {
          const [x = 0, y = 0, z = 0] = points[(by.length ? (by[at - 1] ?? 1) : at) - 1] ?? [];
          return [x, y, z];
        }),
      );
    }
    case 'IfcPolygonalFaceSet': {
      const points = triples(model, model.one(item, 'Coordinates'), 'CoordList');
      const by = plainNumbers(model.value(item, 'PnIndex'));
      const run = (ids: readonly number[]): Vec3[] =>
        ids.map(at => {
          const [x = 0, y = 0, z = 0] = points[(by.length ? (by[at - 1] ?? 1) : at) - 1] ?? [];
          return [x, y, z];
        });
      return model
        .many(item, 'Faces')
        .flatMap(face =>
          flatFaces(
            run(plainNumbers(model.value(face, 'CoordIndex'))),
            triples(model, face, 'InnerCoordIndices').map(run),
          ),
        );
    }
    case 'IfcBooleanResult':
    case 'IfcBooleanClippingResult':
      return booleanFaces(work, item);
    case 'IfcCsgSolid':
      return itemFaces(work, model.one(item, 'TreeRootExpression'));
    case 'IfcBoundingBox': {
      const at = { ...IDENTITY, o: pointOf(model, model.one(item, 'Corner')) };
      const n = (name: string): number => model.number(item, name) ?? 0;
      return boxFaces(at, n('XDim'), n('YDim'), n('ZDim'));
    }
    default:
      return primitive(work, item);
  }
}
/* the parts of an item, with a colour each where the file says one; a mapped item is another shape, placed */
function partsOf(work: Work, item: Entity, at: Placement, deep = 0): Part[] {
  const { model } = work;
  const look = lookOfItem(model, item);
  if (item.type === 'IfcMappedItem' && deep < 20) {
    const source = model.one(item, 'MappingSource');
    const from = axesOf(model, model.one(source, 'MappingOrigin'));
    const to = within(at, within(operatorOf(model, model.one(item, 'MappingTarget')), from));
    return model
      .many(model.one(source, 'MappedRepresentation'), 'Items')
      .flatMap(one => partsOf(work, one, to, deep + 1))
      .map(part => (part.look || !look ? part : { ...part, look }));
  }
  const faces = itemFaces(work, item);
  if (!faces) {
    work.missed.add(item.type);
    return [];
  }
  return [{ faces: moved(faces, at), ...(look ? { look } : {}) }];
}

/** The representation of an element that is drawn: its Body, or the one that stands for it where it has none. */
export function bodyOf(model: Model, product: Entity): Entity | undefined {
  const all = model.many(model.one(product, 'Representation'), 'Representations');
  const called = (name: string): Entity | undefined =>
    all.find(one => model.words(one, 'RepresentationIdentifier').toLowerCase() === name);
  const [only, more] = all;
  const drawn =
    only &&
    !more &&
    !['axis', 'footprint', 'plan'].includes(model.words(only, 'RepresentationIdentifier').toLowerCase());
  return called('body') ?? called('facetation') ?? called('box') ?? (drawn ? only : undefined);
}
const scaled = (faces: readonly Face[], by: number): Face[] =>
  by === 1 ? [...faces] : faces.map(face => face.map(p => times(p, by)));

const kept = new WeakMap<Model, Map<string, Shape>>();
/** The shape of an element, in metres and where it stands, its openings cut out of it. */
export function shapeOf(model: Model, product: Entity): Shape {
  let known = kept.get(model);
  if (!known) {
    known = new Map();
    kept.set(model, known);
  }
  const had = known.get(product.id);
  if (had) {
    return had;
  }
  const work: Work = { model, missed: new Set() };
  const at = placeOf(model, model.one(product, 'ObjectPlacement'));
  const metres = unitsOf(model).length;
  let parts = model
    .many(bodyOf(model, product), 'Items')
    .flatMap(item => partsOf(work, item, at))
    .map(part => ({ ...part, faces: scaled(part.faces, metres) }));
  for (const relation of model.usersOf(product.id, 'IfcRelVoidsElement')) {
    const opening = model.one(relation, 'RelatedOpeningElement');
    if (model.one(relation, 'RelatingBuildingElement') !== product || !opening) {
      continue;
    }
    const hole = shapeOf(model, opening).parts.flatMap(part => part.faces);
    parts = parts.map(part => (isCuttable(part.faces, hole) ? { ...part, faces: taken(part.faces, hole) } : part));
  }
  const shape = { parts, missed: [...work.missed] };
  known.set(product.id, shape);
  return shape;
}

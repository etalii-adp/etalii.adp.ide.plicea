/* Writing shapes and placements into a model. What an element had is changed where it stands as long as nothing else uses
   it, so that a wall that becomes higher changes one number of the file; otherwise new entities take its place, and what
   nothing uses any more goes. Everything is given in metres and written in the units of the file. */
import { newShortGuid } from '../../../../../core/platform/ids';
import { axesOf, outlinesOf } from './curves';
import type { Entity, Model } from './model';
import { bodyOf, placeOf, type Look } from './shapes';
import { unitsOf } from './units';
import { isList, isRef, ref, tidy, word, type Ref, type Value } from './values';
import { dot, less, placedAt, times, type Placement, type Vec2, type Vec3 } from './vectors';

/* ---- identities ---- */

const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$';
/** A new GlobalId: the 128 bits of a UUID in the 22 characters IFC writes them in. */
export function globalId(): string {
  /* made where every id is, so that an edit that is run again on what somebody else changed makes the same ones */
  let bits = 0n;
  for (const digit of newShortGuid()) {
    bits = bits * 36n + BigInt(Number.parseInt(digit, 36));
  }
  let said = '';
  for (let at = 0; at < 22; at++) {
    said = (DIGITS[Number(bits & 63n)] ?? '0') + said;
    bits >>= 6n;
  }
  return said;
}
/** Makes an entity that has an identity of its own: an element, a relation, a set of properties. */
export function rooted(model: Model, type: string, values: Readonly<Record<string, Value | undefined>>): Ref {
  const history = model.schema.attribute(type, 'OwnerHistory');
  const had = model.first('IfcOwnerHistory');
  return model.create(type, {
    GlobalId: globalId(),
    OwnerHistory: had ? ref(had.id) : history && !history.optional ? ownerHistory(model) : null,
    ...values,
  });
}
/* who made it, which IFC2x3 wants said of everything */
function ownerHistory(model: Model): Ref {
  const organization = model.create('IfcOrganization', { Name: 'Plicea' });
  const person = model.create('IfcPerson', { FamilyName: 'Unknown' });
  return model.create('IfcOwnerHistory', {
    OwningUser: model.create('IfcPersonAndOrganization', { ThePerson: person, TheOrganization: organization }),
    OwningApplication: model.create('IfcApplication', {
      ApplicationDeveloper: organization,
      Version: '1',
      ApplicationFullName: 'Plicea',
      ApplicationIdentifier: 'Plicea',
    }),
    ChangeAction: word('NOCHANGE'),
    CreationDate: 0,
  });
}

/* ---- points, directions and placements ---- */

const inFile = (model: Model, metres: number): number => tidy(metres / unitsOf(model).length);
const coordinates = (values: readonly number[]): number[] => values.map(tidy);
const mine = (model: Model, entity: Entity | undefined, type: string): entity is Entity =>
  entity?.type === type && model.usersOf(entity.id).length === 1;

/* puts another entity in the place of what an attribute names, and lets go of what was there */
function replace(model: Model, holder: Entity, attribute: string, by: Ref | null): void {
  const was = model.value(holder, attribute);
  model.set(holder, attribute, by);
  if (isRef(was)) {
    model.sweep([was.ref]);
  }
}
function setNumbers(
  model: Model,
  holder: Entity,
  attribute: string,
  type: 'IfcCartesianPoint' | 'IfcDirection',
  values: readonly number[],
): void {
  const key = type === 'IfcDirection' ? 'DirectionRatios' : 'Coordinates';
  const had = model.one(holder, attribute);
  const said = coordinates(values);
  const now = had?.type === type ? model.numbers(had, key) : [];
  if (now.length === said.length && now.every((one, at) => Math.abs(one - (said[at] ?? 0)) < 1e-9)) {
    return;
  }
  if (mine(model, had, type)) {
    model.set(had, key, said);
  } else {
    replace(model, holder, attribute, model.create(type, { [key]: said }));
  }
}
const isPlain = (a: Vec3, b: Vec3): boolean => Math.hypot(...less(a, b)) < 1e-9;
/** Makes an attribute of an entity say a placement, whose origin is in metres. */
export function setAxes(model: Model, holder: Entity, attribute: string, at: Placement): void {
  let axes = model.one(holder, attribute);
  if (axes?.type === 'IfcAxis2Placement3D') {
    const was = axesOf(model, axes);
    const metres = unitsOf(model).length;
    if (
      isPlain(was.x, at.x) &&
      isPlain(was.z, at.z) &&
      was.o.every((one, index) => Math.abs(one - inFile(model, at.o[index] ?? 0)) * metres < 1e-9)
    ) {
      return;
    }
  }
  if (!mine(model, axes, 'IfcAxis2Placement3D')) {
    replace(
      model,
      holder,
      attribute,
      model.create('IfcAxis2Placement3D', { Location: model.create('IfcCartesianPoint', { Coordinates: [0, 0, 0] }) }),
    );
    axes = model.one(holder, attribute);
  }
  if (!axes) {
    return;
  }
  setNumbers(
    model,
    axes,
    'Location',
    'IfcCartesianPoint',
    at.o.map(one => inFile(model, one)),
  );
  if (isPlain(at.z, [0, 0, 1]) && isPlain(at.x, [1, 0, 0])) {
    for (const name of ['Axis', 'RefDirection']) {
      if (model.value(axes, name) !== null) {
        replace(model, axes, name, null);
      }
    }
    return;
  }
  setNumbers(model, axes, 'Axis', 'IfcDirection', at.z);
  setNumbers(model, axes, 'RefDirection', 'IfcDirection', at.x);
}
/** The placement of something in the model, in metres. */
export function frameOf(model: Model, object: Entity | undefined): Placement {
  const at = placeOf(model, model.one(object, 'ObjectPlacement'));
  return { ...at, o: times(at.o, unitsOf(model).length) };
}
const relativeTo = (outer: Placement, at: Placement): Placement => {
  const turned = (v: Vec3): Vec3 => [dot(v, outer.x), dot(v, outer.y), dot(v, outer.z)];
  return { x: turned(at.x), y: turned(at.y), z: turned(at.z), o: turned(less(at.o, outer.o)) };
};
/** Puts an element where a placement of the model says, keeping what it is placed relative to. */
export function setFrame(model: Model, object: Entity, at: Placement, around?: Entity): void {
  let placement = model.one(object, 'ObjectPlacement');
  if (placement?.type !== 'IfcLocalPlacement') {
    const outer = model.one(around, 'ObjectPlacement');
    model.set(
      object,
      'ObjectPlacement',
      model.create('IfcLocalPlacement', { PlacementRelTo: outer ? ref(outer.id) : null }),
    );
    placement = model.one(object, 'ObjectPlacement');
  } else if (model.usersOf(placement.id, 'IfcProduct').length > 1) {
    /* two elements that stand in the same place share it: this one gets its own */
    const { PlacementRelTo } = Object.fromEntries(placement.values);
    replace(model, object, 'ObjectPlacement', model.create('IfcLocalPlacement', { PlacementRelTo }));
    placement = model.one(object, 'ObjectPlacement');
  }
  if (!placement) {
    return;
  }
  const metres = unitsOf(model).length;
  const from = placeOf(model, model.one(placement, 'PlacementRelTo'));
  setAxes(model, placement, 'RelativePlacement', relativeTo({ ...from, o: times(from.o, metres) }, at));
}

/* ---- shapes ---- */

/** The outline a solid is drawn along: a box or a circle around the middle, or corners. */
export type Profile =
  | { readonly is: 'box'; readonly width: number; readonly height: number }
  | { readonly is: 'round'; readonly diameter: number }
  | { readonly is: 'corners'; readonly outer: readonly Vec2[]; readonly holes?: ReadonlyArray<readonly Vec2[]> };
/** An outline moved a distance along the z axis of its placement. */
export interface Solid {
  readonly profile: Profile;
  readonly at: Placement;
  readonly depth: number;
  readonly look?: Look;
}
const PROFILES = {
  box: 'IfcRectangleProfileDef',
  round: 'IfcCircleProfileDef',
  corners: 'IfcArbitraryClosedProfileDef',
};

function polyline(model: Model, points: readonly Vec2[], closed: boolean): Ref {
  const made = points.map(([x, y]) =>
    model.create('IfcCartesianPoint', { Coordinates: [inFile(model, x), inFile(model, y)] }),
  );
  const [first] = made;
  return model.create('IfcPolyline', { Points: closed && first ? [...made, first] : made });
}
/** Makes an attribute of an entity a line through points, in metres. */
export function setPolyline(
  model: Model,
  holder: Entity,
  attribute: string,
  points: readonly Vec2[],
  closed: boolean,
): void {
  const had = model.one(holder, attribute);
  const listed = model.value(had, 'Points');
  const held = had?.type === 'IfcPolyline' ? model.many(had, 'Points') : [];
  const loops = isList(listed) && listed.length === points.length + 1 && held[0] === held.at(-1);
  if (
    mine(model, had, 'IfcPolyline') &&
    held.length === points.length + (closed ? 1 : 0) &&
    (!closed || loops) &&
    held.every(one => model.usersOf(one.id).length === 1)
  ) {
    points.forEach(([x, y], at) => {
      const point = held[at];
      if (point) {
        const [wasX = 0, wasY = 0] = model.numbers(point, 'Coordinates');
        const now = [inFile(model, x), inFile(model, y)];
        if (Math.abs(wasX - (now[0] ?? 0)) > 1e-7 || Math.abs(wasY - (now[1] ?? 0)) > 1e-7) {
          model.set(point, 'Coordinates', now);
        }
      }
    });
    return;
  }
  replace(model, holder, attribute, polyline(model, points, closed));
}
function profileMade(model: Model, profile: Profile): Ref {
  const AREA = { ProfileType: word('AREA') };
  switch (profile.is) {
    case 'box':
      return model.create(PROFILES.box, {
        ...AREA,
        /* IFC2x3 wants the place of a profile said */
        Position: model.create('IfcAxis2Placement2D', {
          Location: model.create('IfcCartesianPoint', { Coordinates: [0, 0] }),
        }),
        XDim: inFile(model, profile.width),
        YDim: inFile(model, profile.height),
      });
    case 'round':
      return model.create(PROFILES.round, {
        ...AREA,
        Position: model.create('IfcAxis2Placement2D', {
          Location: model.create('IfcCartesianPoint', { Coordinates: [0, 0] }),
        }),
        Radius: inFile(model, profile.diameter / 2),
      });
    default:
      return profile.holes?.length
        ? model.create('IfcArbitraryProfileDefWithVoids', {
            ...AREA,
            OuterCurve: polyline(model, profile.outer, true),
            InnerCurves: profile.holes.map(hole => polyline(model, hole, true)),
          })
        : model.create(PROFILES.corners, { ...AREA, OuterCurve: polyline(model, profile.outer, true) });
  }
}
function setNumber(model: Model, entity: Entity, attribute: string, metres: number): void {
  const now = inFile(model, metres);
  if (Math.abs((model.number(entity, attribute) ?? Number.NaN) - now) < 1e-9) {
    return;
  }
  model.set(entity, attribute, now);
}
/** Makes a solid have a profile. */
export function setProfile(model: Model, solid: Entity, profile: Profile): void {
  const had = model.one(solid, 'SweptArea');
  if (profile.is === 'box' && mine(model, had, PROFILES.box)) {
    setNumber(model, had, 'XDim', profile.width);
    setNumber(model, had, 'YDim', profile.height);
  } else if (profile.is === 'round' && mine(model, had, PROFILES.round)) {
    setNumber(model, had, 'Radius', profile.diameter / 2);
  } else if (profile.is === 'corners' && !profile.holes?.length && mine(model, had, PROFILES.corners)) {
    setPolyline(model, had, 'OuterCurve', profile.outer, true);
  } else if (
    profile.is === 'corners' &&
    profile.holes?.length &&
    mine(model, had, 'IfcArbitraryProfileDefWithVoids') &&
    model.many(had, 'InnerCurves').length === profile.holes.length
  ) {
    setPolyline(model, had, 'OuterCurve', profile.outer, true);
    const inner = model.many(had, 'InnerCurves');
    profile.holes.forEach((hole, at) => {
      /* a hole is an entry of a list, so it is written by way of a holder of its own */
      const curve = inner[at];
      const points = curve ? model.many(curve, 'Points') : [];
      if (curve && points.length === hole.length + 1) {
        hole.forEach(([x, y], index) => {
          const point = points[index];
          if (point) {
            model.set(point, 'Coordinates', [inFile(model, x), inFile(model, y)]);
          }
        });
      }
    });
  } else {
    replace(model, solid, 'SweptArea', profileMade(model, profile));
  }
}
function styleOf(model: Model, { colour, clear }: Look, name: string | null = null): Ref {
  const [red, green, blue] = colour.map(one => tidy(Math.round(one * 1000) / 1000));
  const style = model.create('IfcSurfaceStyle', {
    Name: name,
    Side: word('BOTH'),
    Styles: [
      model.create(clear && model.schema.name === 'IFC2X3' ? 'IfcSurfaceStyleRendering' : 'IfcSurfaceStyleShading', {
        SurfaceColour: model.create('IfcColourRgb', { Red: red, Green: green, Blue: blue }),
        Transparency: clear || null,
        ReflectanceMethod: word('NOTDEFINED'),
      }),
    ],
  });
  return model.schema.name === 'IFC2X3' ? model.create('IfcPresentationStyleAssignment', { Styles: [style] }) : style;
}
/** Gives an item of a shape a colour of its own, or takes it away. */
export function paint(model: Model, item: Entity, look: Look | undefined): void {
  for (const styled of model.usersOf(item.id, 'IfcStyledItem')) {
    if (model.one(styled, 'Item') === item) {
      const styles = model.many(styled, 'Styles').map(one => one.id);
      model.remove(styled.id);
      model.sweep(styles);
    }
  }
  if (look) {
    model.create('IfcStyledItem', { Item: ref(item.id), Styles: [styleOf(model, look)] });
  }
}
/** Gives a material a colour, which every element of it without a colour of its own is drawn in. */
export function paintMaterial(model: Model, material: Entity, look: Look): void {
  for (const one of model.usersOf(material.id, 'IfcMaterialDefinitionRepresentation')) {
    model.remove(one.id);
  }
  const context = contextOf(model, 'Body');
  model.create('IfcMaterialDefinitionRepresentation', {
    Representations: [
      model.create('IfcStyledRepresentation', {
        ContextOfItems: context,
        RepresentationIdentifier: 'Style',
        RepresentationType: 'Material',
        Items: [
          model.create('IfcStyledItem', { Styles: [styleOf(model, look, model.words(material, 'Name') || null)] }),
        ],
      }),
    ],
    RepresentedMaterial: ref(material.id),
  });
}
/** The context the shapes of a model are in: the one for bodies or axes where there is one, else the whole one. */
export function contextOf(model: Model, identifier: 'Body' | 'Axis'): Ref {
  const all = model.all('IfcGeometricRepresentationContext');
  const found =
    all.find(
      one =>
        one.type === 'IfcGeometricRepresentationSubContext' &&
        model.words(one, 'ContextIdentifier').toLowerCase() === identifier.toLowerCase(),
    ) ??
    all.find(
      one =>
        model.words(one, 'ContextType').toLowerCase() === 'model' &&
        one.type !== 'IfcGeometricRepresentationSubContext',
    ) ??
    all[0];
  if (found) {
    return ref(found.id);
  }
  const made = model.create('IfcGeometricRepresentationContext', {
    ContextType: 'Model',
    CoordinateSpaceDimension: 3,
    Precision: 1e-5,
    WorldCoordinateSystem: model.create('IfcAxis2Placement3D', {
      Location: model.create('IfcCartesianPoint', { Coordinates: [0, 0, 0] }),
    }),
  });
  const project = model.first('IfcProject');
  if (project) {
    const had = model.value(project, 'RepresentationContexts');
    model.set(project, 'RepresentationContexts', [...(isList(had) ? had : []), made]);
  }
  return made;
}
/* the shape of an element that is called Body or Axis, made where it has none */
function representation(model: Model, object: Entity, identifier: 'Body' | 'Axis', type: string): Entity | undefined {
  let shape = model.one(object, 'Representation');
  if (!shape) {
    model.set(object, 'Representation', model.create('IfcProductDefinitionShape', { Representations: [] }));
    shape = model.one(object, 'Representation');
  }
  if (!shape) {
    return undefined;
  }
  const had =
    identifier === 'Body'
      ? bodyOf(model, object)
      : model.many(shape, 'Representations').find(one => model.words(one, 'RepresentationIdentifier') === identifier);
  if (had) {
    return had;
  }
  const made = model.create('IfcShapeRepresentation', {
    ContextOfItems: contextOf(model, identifier),
    RepresentationIdentifier: identifier,
    RepresentationType: type,
    Items: [],
  });
  const listed = model.value(shape, 'Representations');
  model.set(shape, 'Representations', [...(isList(listed) ? listed : []), made]);
  return model.get(made);
}
/** Makes the body of an element some solids. */
export function setBody(model: Model, object: Entity, solids: readonly Solid[]): void {
  const body = representation(model, object, 'Body', 'SweptSolid');
  if (!body) {
    return;
  }
  const had = model.many(body, 'Items');
  if (
    had.length === solids.length &&
    had.every(one => mine(model, one, 'IfcExtrudedAreaSolid') || isStyled(model, one))
  ) {
    const was = solidsOf(model, object);
    solids.forEach((solid, at) => {
      const item = had[at];
      if (item) {
        const drawn = was?.[at];
        if (!drawn || !sameOutline(drawn, solid)) {
          setProfile(model, item, solid.profile);
          setAxes(model, item, 'Position', solid.at);
        }
        setNumbers(model, item, 'ExtrudedDirection', 'IfcDirection', [0, 0, 1]);
        setNumber(model, item, 'Depth', solid.depth);
      }
    });
    return;
  }
  const look = had.map(one => model.usersOf(one.id, 'IfcStyledItem')[0]).find(Boolean);
  const styles = look ? model.value(look, 'Styles') : null;
  const items = solids.map(solid => {
    const item = model.create('IfcExtrudedAreaSolid', {
      SweptArea: profileMade(model, solid.profile),
      ExtrudedDirection: model.create('IfcDirection', { DirectionRatios: [0, 0, 1] }),
      Depth: inFile(model, solid.depth),
    });
    const entity = model.get(item);
    if (entity) {
      setAxes(model, entity, 'Position', solid.at);
      if (solid.look) {
        paint(model, entity, solid.look);
      } else if (styles) {
        model.create('IfcStyledItem', { Item: item, Styles: styles });
      }
    }
    return item;
  });
  model.set(body, 'Items', items);
  model.set(body, 'RepresentationType', 'SweptSolid');
  for (const one of had) {
    for (const styled of model.usersOf(one.id, 'IfcStyledItem')) {
      model.remove(styled.id);
    }
  }
  model.sweep(had.map(one => one.id));
}
/* whether a solid is drawn along the outline that is wanted already, however another program said it */
function sameOutline(
  drawn: { readonly outer: readonly Vec2[]; readonly holes: readonly unknown[]; readonly at: Placement },
  { profile, at }: Solid,
): boolean {
  if (profile.is === 'round' || drawn.holes.length || (profile.is === 'corners' && profile.holes?.length)) {
    return false;
  }
  const [w, h] = profile.is === 'box' ? [profile.width / 2, profile.height / 2] : [0, 0];
  const wanted: readonly Vec2[] =
    profile.is === 'box'
      ? [
          [-w, -h],
          [w, -h],
          [w, h],
          [-w, h],
        ]
      : profile.outer;
  const count = wanted.length;
  if (count !== drawn.outer.length || !isPlain(drawn.at.z, at.z)) {
    return false;
  }
  const now = drawn.outer.map(([x, y]) => placedAt(drawn.at, [x, y, 0]));
  const then = wanted.map(([x, y]) => placedAt(at, [x, y, 0]));
  const near = (a: Vec3 | undefined, b: Vec3 | undefined): boolean => !!a && !!b && Math.hypot(...less(a, b)) < 1e-7;
  const from = now.findIndex(one => near(one, then[0]));
  return (
    from >= 0 &&
    [1, -1].some(way => then.every((one, index) => near(one, now[(from + way * index + count * 2) % count])))
  );
}
/* a solid that is used by its body and by its colour */
const isStyled = (model: Model, item: Entity): boolean =>
  item.type === 'IfcExtrudedAreaSolid' &&
  model.usersOf(item.id).filter(one => one.type !== 'IfcStyledItem').length === 1;
/** Makes the axis of an element a line from its origin along its x axis. */
export function setAxisLine(model: Model, object: Entity, length: number): void {
  const axis = representation(model, object, 'Axis', 'Curve2D');
  if (!axis) {
    return;
  }
  const [line] = model.many(axis, 'Items');
  const points: Vec2[] = [
    [0, 0],
    [length, 0],
  ];
  const now = line?.type === 'IfcPolyline' ? model.many(line, 'Points') : [];
  const [, end] = now;
  if (line && now.length === 2 && end && model.usersOf(line.id).length === 1) {
    const [x = 0, y = 0] = model.numbers(end, 'Coordinates');
    const [x0 = 0, y0 = 0] = model.numbers(now[0], 'Coordinates');
    if (x0 === 0 && y0 === 0 && y === 0) {
      if (Math.abs(x - inFile(model, length)) > 1e-7) {
        if (model.usersOf(end.id).length === 1) {
          model.set(end, 'Coordinates', [inFile(model, length), 0]);
          return;
        }
      } else {
        return;
      }
    }
  }
  const was = model.many(axis, 'Items').map(one => one.id);
  model.set(axis, 'Items', [polyline(model, points, false)]);
  model.sweep(was);
}
/** Sets an attribute that is a length, where the entity has it. */
export function setLength(model: Model, entity: Entity, attribute: string, metres: number): void {
  if (model.schema.attribute(entity.type, attribute)) {
    setNumber(model, entity, attribute, metres);
  }
}

/** The solids the body of an element is made of, in metres; nothing where it is made of anything else. */
export function solidsOf(
  model: Model,
  object: Entity,
): Array<{ item: Entity; outer: Vec2[]; holes: Vec2[][]; at: Placement; way: Vec3; depth: number }> | undefined {
  const items = model.many(bodyOf(model, object), 'Items');
  if (!items.length || !items.every(one => one.type === 'IfcExtrudedAreaSolid')) {
    return undefined;
  }
  const by = unitsOf(model).length;
  const scaled = (points: readonly Vec2[]): Vec2[] => points.map(([x, y]) => [x * by, y * by]);
  const found = items.map(item => {
    const outlines = outlinesOf(model, model.one(item, 'SweptArea'));
    const [outline] = outlines ?? [];
    if (!outline || outlines?.length !== 1) {
      return undefined;
    }
    const at = axesOf(model, model.one(item, 'Position'));
    const [x = 0, y = 0, z = 1] = model.numbers(model.one(item, 'ExtrudedDirection'), 'DirectionRatios');
    return {
      item,
      outer: scaled(outline.outer),
      holes: outline.holes.map(scaled),
      at: { ...at, o: times(at.o, by) },
      way: [x, y, z] as const,
      depth: (model.number(item, 'Depth') ?? 0) * by,
    };
  });
  return found.every(one => one !== undefined) ? found : undefined;
}

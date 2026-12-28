/* Writing identities, points, directions and placements into a model. */
import { newShortGuid } from '../../../../../../core/platform/ids';
import { axesOf } from './curves';
import type { Entity, Model } from '../model';
import { placeOf } from './shapes';
import { unitsOf } from '../schema/units';
import { isRef, ref, tidy, word, type Ref, type Value } from '../schema/values';
import { dot, less, times, type Placement, type Vec3 } from './vectors';

export const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$';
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
export function ownerHistory(model: Model): Ref {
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
export const inFile = (model: Model, metres: number): number => tidy(metres / unitsOf(model).length);
export const coordinates = (values: readonly number[]): number[] => values.map(tidy);
export const mine = (model: Model, entity: Entity | undefined, type: string): entity is Entity =>
  entity?.type === type && model.usersOf(entity.id).length === 1;
/* puts another entity in the place of what an attribute names, and lets go of what was there */
export function replace(model: Model, holder: Entity, attribute: string, by: Ref | null): void {
  const was = model.value(holder, attribute);
  model.set(holder, attribute, by);
  if (isRef(was)) {
    model.sweep([was.ref]);
  }
}
/** Writes a list of numbers into an attribute, where the entity does not say them already. */
export function setNumbers(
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
export const isPlain = (a: Vec3, b: Vec3): boolean => Math.hypot(...less(a, b)) < 1e-9;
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
export const relativeTo = (outer: Placement, at: Placement): Placement => {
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

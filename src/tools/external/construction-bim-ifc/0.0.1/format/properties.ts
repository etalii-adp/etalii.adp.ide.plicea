/* The property sets of an element, a type or the project: names and values any program reads, kept in sets by relations
   of their own. A value keeps the type the file gave it as long as what is set still fits it. */
import { plain, type Entity, type Model } from './model';
import { rooted } from './shapes/placing';
import { kindOfValue } from './schema/schema';
import { isRef, isTyped, isWord, ref, valued, type Value } from './schema/values';
import { nonEmpty } from '../../../../../core/platform/present';

export type Said = string | number | boolean;
export interface Property {
  readonly name: string;
  /** nothing where it is of a kind that is only looked at, as a table */
  readonly value: Said | undefined;
  /** the type the file gives the value: IfcLengthMeasure */
  readonly type: string;
  readonly description: string;
  readonly id: string;
}
export interface PropertySet {
  readonly id: string;
  readonly name: string;
  readonly properties: readonly Property[];
  /** whether it says how much of something there is, which is not set by hand */
  readonly quantities?: boolean;
}

/* the sets of an object: what its relations name, or what a type holds itself */
export function setsOf(model: Model, object: Entity): Entity[] {
  if (model.is(object, 'IfcTypeObject')) {
    return model.many(object, 'HasPropertySets');
  }
  return model
    .usersOf(object.id, 'IfcRelDefinesByProperties')
    .filter(one => model.many(one, 'RelatedObjects').includes(object))
    .flatMap(one => model.many(one, 'RelatingPropertyDefinition'));
}
const QUANTITIES = ['LengthValue', 'AreaValue', 'VolumeValue', 'CountValue', 'WeightValue', 'TimeValue'];
function propertyOf(model: Model, entity: Entity): Property {
  const attribute = model.is(entity, 'IfcPhysicalSimpleQuantity')
    ? (QUANTITIES.find(name => model.number(entity, name) !== undefined) ?? 'LengthValue')
    : 'NominalValue';
  const value = model.value(entity, attribute);
  const said = plain(value);
  return {
    id: entity.id,
    name: model.words(entity, 'Name'),
    value: typeof said === 'object' ? undefined : said,
    type: isTyped(value) ? value.type : '',
    description: model.words(entity, 'Description'),
  };
}
/** The property sets an object has, in the order of the file. */
export const propertySetsOf = (model: Model, object: Entity): PropertySet[] =>
  setsOf(model, object).flatMap(set =>
    set.type === 'IfcPropertySet'
      ? [
          {
            id: set.id,
            name: model.words(set, 'Name'),
            properties: model.many(set, 'HasProperties').map(one => propertyOf(model, one)),
          },
        ]
      : set.type === 'IfcElementQuantity'
        ? [
            {
              id: set.id,
              name: model.words(set, 'Name'),
              properties: model.many(set, 'Quantities').map(one => propertyOf(model, one)),
              quantities: true,
            },
          ]
        : [],
  );

const typeFor = (value: Said): string =>
  typeof value === 'number' ? 'IfcReal' : typeof value === 'boolean' ? 'IfcBoolean' : 'IfcText';
/* the value with the type the property had, where it fits, else with a plain one */
function typedAs(value: Said, was: Value, wanted?: string): Value {
  const type = wanted ?? (isTyped(was) ? was.type : undefined);
  const kind = type ? kindOfValue(type) : '';
  const fits =
    typeof value === 'number'
      ? kind === 'r' || (kind === 'i' && Number.isInteger(value))
      : typeof value === 'boolean'
        ? kind === 'b' || kind === 'l'
        : kind === 's';
  return valued(type && fits ? type : typeFor(value), value);
}
/** Sets a property of an object, in a set of a name; the set and the property are made where they are not there. */
export function setProperty(
  model: Model,
  object: Entity,
  set: string,
  name: string,
  value: Said,
  more: { type?: string; description?: string } = {},
): void {
  const holder = ownSet(model, object, set);
  const had = holder && model.many(holder, 'HasProperties').find(one => model.words(one, 'Name') === name);
  if (had?.type === 'IfcPropertySingleValue') {
    const was = model.value(had, 'NominalValue');
    if (plain(was) !== value || (more.type && isTyped(was) && was.type !== more.type)) {
      model.set(had, 'NominalValue', typedAs(value, was, more.type));
    }
    if (more.description !== undefined && model.words(had, 'Description') !== more.description) {
      model.set(had, 'Description', more.description || null);
    }
    return;
  }
  if (had) {
    throw new Error(`${name} of ${set} is a ${had.type}, which is only looked at here.`);
  }
  const made = model.create('IfcPropertySingleValue', {
    Name: name,
    Description: nonEmpty(more.description) ?? null,
    NominalValue: typedAs(value, null, more.type),
  });
  if (holder) {
    model.set(holder, 'HasProperties', [...model.many(holder, 'HasProperties').map(one => ref(one.id)), made]);
    return;
  }
  const created = rooted(model, 'IfcPropertySet', { Name: set, HasProperties: [made] });
  if (model.is(object, 'IfcTypeObject')) {
    model.set(object, 'HasPropertySets', [...setsOf(model, object).map(one => ref(one.id)), created]);
  } else {
    rooted(model, 'IfcRelDefinesByProperties', {
      RelatedObjects: [ref(object.id)],
      RelatingPropertyDefinition: created,
    });
  }
}
/* The set of an object by its name, which it alone has: one it shares with others is copied for it first, so that what
   is set of one element is not set of all. */
function ownSet(model: Model, object: Entity, name: string): Entity | undefined {
  const found = setsOf(model, object).find(one => one.type === 'IfcPropertySet' && model.words(one, 'Name') === name);
  if (!found || model.is(object, 'IfcTypeObject')) {
    return found;
  }
  const relation = model
    .usersOf(found.id, 'IfcRelDefinesByProperties')
    .find(one => model.many(one, 'RelatedObjects').includes(object));
  const others = relation ? model.many(relation, 'RelatedObjects').filter(one => one !== object) : [];
  if (!relation || !others.length) {
    return found;
  }
  model.set(
    relation,
    'RelatedObjects',
    others.map(one => ref(one.id)),
  );
  const copied = model
    .many(found, 'HasProperties')
    .map(one => model.create(one.type, Object.fromEntries([...one.values])));
  const made = rooted(model, 'IfcPropertySet', { Name: name, HasProperties: copied });
  rooted(model, 'IfcRelDefinesByProperties', { RelatedObjects: [ref(object.id)], RelatingPropertyDefinition: made });
  return model.get(made);
}
/** Takes a property away, and its set with the last of them. */
export function removeProperty(model: Model, object: Entity, set: string, name: string): boolean {
  const had = setsOf(model, object).some(
    one =>
      one.type === 'IfcPropertySet' &&
      model.words(one, 'Name') === set &&
      model.many(one, 'HasProperties').some(property => model.words(property, 'Name') === name),
  );
  if (!had) {
    return false;
  }
  const holder = ownSet(model, object, set);
  const rest = model.many(holder, 'HasProperties').filter(one => model.words(one, 'Name') !== name);
  if (!holder) {
    return false;
  }
  if (rest.length) {
    const gone = model.many(holder, 'HasProperties').filter(one => !rest.includes(one));
    model.set(
      holder,
      'HasProperties',
      rest.map(one => ref(one.id)),
    );
    model.sweep(gone.map(one => one.id));
  } else {
    model.remove(holder.id);
  }
  return true;
}
/** What an attribute says, as a person reads it. */
export const saidOf = (value: Value): string => {
  const said = plain(value);
  return said === null || isRef(said)
    ? ''
    : isWord(said)
      ? said.word.toLowerCase().replace(/_/g, ' ')
      : typeof said === 'object'
        ? ''
        : String(said);
};

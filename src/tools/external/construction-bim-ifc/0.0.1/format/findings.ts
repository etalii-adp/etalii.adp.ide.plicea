/* What is wrong in an IFC file: what cannot be read, what the schema does not allow, identities that are there twice,
   formulas that cannot be worked out, and doors and windows that do not fit in their walls. Each is said on the line of
   the entity it is about. */
import { elementsOf, isShown, storeysOf } from './elements';
import { lineOfEntity, modelOf } from './file';
import { ELEVATION, FORMULAS, namesFor, PARAMETERS, parametersOf, worked } from './shapes/formulas';
import { wallFrame } from './shapes/frames';
import { fitsType, KIND_NAMES, KINDS, measuresOf } from './schema/kinds';
import type { Entity, Model } from './model';
import { propertySetsOf, setsOf } from './properties';
import { typeOf } from './shapes/shapes';
import { isDerived, isList, isRef, type Value } from './schema/values';

export interface IfcFinding {
  readonly severity: 'error' | 'warning';
  readonly message: string;
  readonly line: number;
  /** the entity it is about */
  readonly id?: string;
}
const MOST = 100;
const GLOBAL_ID = /^[0-3][0-9A-Za-z_$]{21}$/;
const why = (error: unknown): string => (error instanceof Error ? error.message : String(error));
const called = (model: Model, entity: Entity): string =>
  `${model.words(entity, 'Name') || entity.type} (${model.form === 'step' ? '#' : ''}${entity.id})`;

type Say = (severity: IfcFinding['severity'], message: string, entity?: Entity) => void;

function schemaSays(model: Model, say: Say): void {
  const identities = new Map<string, Entity>();
  const wrong = (value: Value, wanted: string): string | undefined => {
    if (isList(value)) {
      return value.map(one => wrong(one, wanted)).find(Boolean);
    }
    const to = isRef(value) ? model.get(value) : undefined;
    return to && model.schema.has(to.type) && !model.schema.is(to.type, wanted) ? to.type : undefined;
  };
  for (const entity of model.entities.values()) {
    for (const attribute of model.schema.attributes(entity.type) ?? []) {
      const value = entity.values.get(attribute.name);
      if (value === undefined || isDerived(value)) {
        continue;
      }
      if (value === null) {
        if (!attribute.optional && !model.schema.isDerived(entity.type, attribute.name)) {
          say('warning', `${called(model, entity)} says no ${attribute.name}, which ${entity.type} has to`, entity);
        }
        continue;
      }
      const other = attribute.entity ? wrong(value, attribute.entity) : undefined;
      if (other) {
        say(
          'error',
          `${attribute.name} of ${called(model, entity)} is an ${other}, and has to be an ${attribute.entity ?? ''}`,
          entity,
        );
      }
    }
    if (model.schema.isAbstract(entity.type)) {
      say('error', `${entity.type} is only what other entities are kinds of, and cannot be there itself`, entity);
    }
    if (model.schema.is(entity.type, 'IfcRoot')) {
      const id = model.words(entity, 'GlobalId');
      const other = identities.get(id);
      if (!GLOBAL_ID.test(id)) {
        say(
          'error',
          `The GlobalId "${id}" of ${called(model, entity)} is none: it has 22 letters, digits, _ or $`,
          entity,
        );
      } else if (other) {
        say('error', `${called(model, entity)} has the GlobalId of ${called(model, other)}`, entity);
      }
      identities.set(id, entity);
    }
  }
}
function formulasSay(model: Model, say: Say): void {
  const project = model.first('IfcProject');
  const parameters = parametersOf(model);
  const kept = project && propertySetsOf(model, project).find(one => one.name === PARAMETERS);
  for (const one of parameters) {
    if (one.error) {
      const at = kept?.properties.find(property => property.name === one.name);
      say('error', `The parameter ${one.name} has no value: ${one.error}`, at ? model.get(at.id) : project);
    }
  }
  const storeys = storeysOf(model);
  const elements = new Map(elementsOf(model).map(one => [one.id, one]));
  const lies = new Set(storeys.map(one => one.id));
  const objects = [...elements.keys(), ...lies, ...model.all('IfcTypeObject').map(one => one.id)].flatMap(
    id => model.get(id) ?? [],
  );
  for (const object of objects) {
    if (!setsOf(model, object).some(one => model.words(one, 'Name') === FORMULAS)) {
      continue;
    }
    const element = elements.get(object.id);
    const kind = KIND_NAMES.find(one => KINDS[one].typed === object.type);
    const known = element ? element.sets : kind ? measuresOf(kind) : lies.has(object.id) ? [ELEVATION] : [];
    const height = element ? storeys.find(one => one.id === element.storey)?.height : kind ? 3 : undefined;
    for (const property of propertySetsOf(model, object).find(one => one.name === FORMULAS)?.properties ?? []) {
      const at = model.get(property.id);
      if (!known.includes(property.name)) {
        say('warning', `${called(model, object)} has a formula for ${property.name}, which is no measure of it`, at);
        continue;
      }
      try {
        worked(String(property.value ?? ''), namesFor(parameters, height));
      } catch (error) {
        say(
          'error',
          `The formula for ${property.name} of ${called(model, object)} cannot be worked out: ${why(error)}`,
          at,
        );
      }
    }
  }
}
function buildingSays(model: Model, say: Say): void {
  if (!model.first('IfcProject')) {
    say('error', 'The file has no IfcProject, which holds everything else');
  }
  const elements = elementsOf(model);
  for (const one of elements) {
    const entity = model.get(one.id);
    if (!entity) {
      continue;
    }
    if (!one.storey && !model.usersOf(one.id, 'IfcRelAggregates').length) {
      say('warning', `${called(model, entity)} stands on no storey`, entity);
    }
    const type = typeOf(model, entity);
    if (type && isShown(model, entity) && !fitsType(one.type, type.type) && kindKnown(type.type)) {
      say('warning', `${called(model, entity)} is of the type ${called(model, type)}, which is ${type.type}`, entity);
    }
  }
  const inWalls = new Map<string, Array<(typeof elements)[number]>>();
  for (const one of elements) {
    if (one.made === 'filling' && one.host !== undefined) {
      inWalls.set(one.host, [...(inWalls.get(one.host) ?? []), one]);
    }
  }
  for (const [host, held] of inWalls) {
    const wall = model.get(host);
    const around = wall && wallFrame(model, wall);
    if (!around) {
      continue;
    }
    const sorted = [...held].sort((a, b) => (a.dims.Offset ?? 0) - (b.dims.Offset ?? 0));
    sorted.forEach((one, at) => {
      const entity = model.get(one.id);
      if (!entity) {
        return;
      }
      const { Offset = 0, Width = 0, Sill = 0, Height = 0 } = one.dims;
      if (Offset < -1e-3 || Offset + Width > around.length + 1e-3) {
        say('error', `${called(model, entity)} runs past the end of its wall, ${called(model, wall)}`, entity);
      } else if (Sill + Height > around.height + 1e-3) {
        say('warning', `${called(model, entity)} is higher than its wall, ${called(model, wall)}`, entity);
      }
      const other = sorted
        .slice(0, at)
        .find(
          before =>
            (before.dims.Offset ?? 0) + (before.dims.Width ?? 0) > Offset + 1e-3 &&
            (before.dims.Sill ?? 0) < Sill + Height - 1e-3 &&
            (before.dims.Sill ?? 0) + (before.dims.Height ?? 0) > Sill + 1e-3,
        );
      const theirs = other && model.get(other.id);
      if (theirs) {
        say(
          'error',
          `${called(model, entity)} and ${called(model, theirs)} are in the same place of their wall`,
          entity,
        );
      }
    });
  }
}
const kindKnown = (type: string): boolean => KIND_NAMES.some(one => KINDS[one].typed === type);

/** What is wrong in a file, and with its name where its ending says another form than the file has. */
export function findingsOf(text: string, name = ''): IfcFinding[] {
  const model = modelOf(text);
  const found: IfcFinding[] = model.faults.map(({ severity, message, line, id }) => ({
    severity,
    message,
    line,
    ...(id === undefined ? {} : { id }),
  }));
  const say: Say = (severity, message, entity) => {
    if (found.length < MOST) {
      found.push({
        severity,
        message,
        line: (entity && lineOfEntity(model, entity.id)) ?? 1,
        ...(entity ? { id: entity.id } : {}),
      });
    }
  };
  const ending = /\.[^.]*$/.exec(name)?.[0].toLowerCase();
  if (
    model.entities.size &&
    ((ending === '.ifc' && model.form === 'xml') || (ending === '.ifcxml' && model.form === 'step'))
  ) {
    say(
      'warning',
      model.form === 'xml'
        ? 'The file holds ifcXML, and its name ends in .ifc: other programs expect .ifcxml'
        : 'The file holds the STEP form of IFC, and its name ends in .ifcxml: other programs expect .ifc',
    );
  }
  if (!model.entities.size) {
    return found;
  }
  schemaSays(model, say);
  buildingSays(model, say);
  formulasSay(model, say);
  return found.slice(0, MOST);
}

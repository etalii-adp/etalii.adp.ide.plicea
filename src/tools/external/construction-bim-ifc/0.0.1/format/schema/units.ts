/* The units of a file: how many metres its length is, and how many radians its angle. Everything beside the file itself
   counts in metres and degrees. */
import type { Entity, Model } from '../model';

const PREFIXES: Readonly<Record<string, number>> = {
  EXA: 1e18,
  PETA: 1e15,
  TERA: 1e12,
  GIGA: 1e9,
  MEGA: 1e6,
  KILO: 1e3,
  HECTO: 1e2,
  DECA: 10,
  DECI: 0.1,
  CENTI: 1e-2,
  MILLI: 1e-3,
  MICRO: 1e-6,
  NANO: 1e-9,
  PICO: 1e-12,
};
export interface Units {
  /** metres of one unit of length */
  readonly length: number;
  /** square and cubic metres of one unit of area and of volume */
  readonly area: number;
  readonly volume: number;
  /** radians of one unit of angle */
  readonly angle: number;
}
const known = new WeakMap<Model, Units>();

function sizeOf(model: Model, unit: Entity | undefined): number | undefined {
  if (model.is(unit, 'IfcSIUnit')) {
    const prefix = PREFIXES[model.words(unit, 'Prefix') || wordOf(model, unit, 'Prefix')] ?? 1;
    const name = wordOf(model, unit, 'Name');
    return name === 'SQUARE_METRE' ? prefix ** 2 : name === 'CUBIC_METRE' ? prefix ** 3 : prefix;
  }
  if (model.is(unit, 'IfcConversionBasedUnit')) {
    const factor = model.one(unit, 'ConversionFactor');
    const by = model.number(factor, 'ValueComponent');
    return by === undefined ? undefined : by * (sizeOf(model, model.one(factor, 'UnitComponent')) ?? 1);
  }
  return undefined;
}
/** A word of a list that an attribute holds, as ELEMENT; empty where it holds none. */
export function wordOf(model: Model, entity: Entity | undefined, attribute: string): string {
  const value = model.value(entity, attribute);
  return typeof value === 'object' && value !== null && 'word' in value ? value.word : '';
}
/** The units of a file; metres and radians where it says none. */
export function unitsOf(model: Model): Units {
  const had = known.get(model);
  if (had) {
    return had;
  }
  const project = model.first('IfcProject');
  const assigned = model.many(model.one(project, 'UnitsInContext'), 'Units');
  const of = (type: string): number | undefined =>
    sizeOf(
      model,
      assigned.find(one => wordOf(model, one, 'UnitType') === type),
    );
  const length = of('LENGTHUNIT') ?? 1;
  const made = {
    length,
    area: of('AREAUNIT') ?? length ** 2,
    volume: of('VOLUMEUNIT') ?? length ** 3,
    angle: of('PLANEANGLEUNIT') ?? 1,
  };
  known.set(model, made);
  return made;
}

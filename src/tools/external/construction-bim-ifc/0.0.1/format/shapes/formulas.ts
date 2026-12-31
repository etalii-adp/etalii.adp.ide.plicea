/* What makes a model parametric: named parameters, and measures of elements and types that are worked out from them.

   A parameter is a property of the project, in a set called Plicea_Parameters, with its value, and with its formula as
   the description where it has one ("=FloorHeight - 0.3"). A measure that follows a formula says so in a set called
   Plicea_Formulas of its element or of its type, so that every program that reads property sets keeps both. Whatever
   changes, everything that has a formula is worked out again.

   A formula has numbers, names, + - * / ^ and brackets, and the functions below. Beside the parameters it may name
   StoreyHeight, how high the storey of the element is up to the next one. How high a storey lies follows a formula over
   the parameters alone. Lengths are meters. */
import type { Entity, Model } from '../model';
import { propertySetsOf, removeProperty, setProperty } from '../properties';
import { unitsOf } from '../schema/units';
import { tidy } from '../schema/values';

export const PARAMETERS = 'Plicea_Parameters';
export const FORMULAS = 'Plicea_Formulas';
/** The name a formula has for how high the storey of its element is. */
export const STOREY_HEIGHT = 'StoreyHeight';
/** The measure of a storey: how high its floor lies. */
export const ELEVATION = 'Elevation';

/* ---- reading a formula ---- */

const FUNCTIONS: Readonly<Record<string, (...values: number[]) => number>> = {
  min: Math.min,
  max: Math.max,
  abs: Math.abs,
  round: value => Math.round(value),
  floor: Math.floor,
  ceil: Math.ceil,
  sqrt: Math.sqrt,
  sin: value => Math.sin((value * Math.PI) / 180),
  cos: value => Math.cos((value * Math.PI) / 180),
  tan: value => Math.tan((value * Math.PI) / 180),
};
export const FUNCTION_NAMES = Object.keys(FUNCTIONS);
const TOKEN = /\s*(?:(\d+(?:\.\d+)?|\.\d+)|([A-Za-z_]\w*)|([-+*/^(),]))/y;
const deepest = 60;

/* reads and works out a formula in one go; what a name says is asked of who works it out */
class Formula {
  private at = 0;
  private token = '';
  private kind: 'number' | 'name' | 'sign' | 'end' = 'end';
  private deep = 0;
  private readonly said: string;
  private readonly named: (name: string) => number;

  constructor(said: string, named: (name: string) => number) {
    this.said = said;
    this.named = named;

    this.next();
  }
  private next(): void {
    TOKEN.lastIndex = this.at;
    const found = TOKEN.exec(this.said);
    if (!found) {
      if (this.said.slice(this.at).trim()) {
        throw new Error(`"${this.said.slice(this.at).trim()[0] ?? ''}" is no part of a formula`);
      }
      this.kind = 'end';
      this.token = '';
      return;
    }
    this.at = TOKEN.lastIndex;
    this.token = found[1] ?? found[2] ?? found[3] ?? '';
    this.kind = found[1] ? 'number' : found[2] ? 'name' : 'sign';
  }
  private takes(sign: string): boolean {
    if (this.kind === 'sign' && this.token === sign) {
      this.next();
      return true;
    }
    return false;
  }
  whole(): number {
    const value = this.sum();
    if (this.kind !== 'end') {
      throw new Error(`"${this.token}" is not expected there`);
    }
    if (!Number.isFinite(value)) {
      throw new Error('it has no value, as a number divided by zero has none');
    }
    return value;
  }
  private sum(): number {
    if (++this.deep > deepest) {
      throw new Error('it has too many brackets in each other');
    }
    let value = this.product();
    for (;;) {
      if (this.takes('+')) {
        value += this.product();
      } else if (this.takes('-')) {
        value -= this.product();
      } else {
        this.deep--;
        return value;
      }
    }
  }
  private product(): number {
    let value = this.signed();
    for (;;) {
      if (this.takes('*')) {
        value *= this.signed();
      } else if (this.takes('/')) {
        value /= this.signed();
      } else {
        return value;
      }
    }
  }
  private signed(): number {
    let sign = 1;
    while (this.kind === 'sign' && (this.token === '-' || this.token === '+')) {
      sign = this.token === '-' ? -sign : sign;
      this.next();
    }
    return sign * this.power();
  }
  private power(): number {
    const base = this.one();
    return this.takes('^') ? base ** this.signedOnce() : base;
  }
  private signedOnce(): number {
    const minus = this.takes('-');
    const value = this.one();
    return minus ? -value : value;
  }
  private one(): number {
    if (this.kind === 'number') {
      const value = Number(this.token);
      this.next();
      return value;
    }
    if (this.kind === 'name') {
      const name = this.token;
      this.next();
      if (!this.takes('(')) {
        return this.named(name);
      }
      const does = Object.hasOwn(FUNCTIONS, name) ? FUNCTIONS[name] : undefined;
      if (!does) {
        throw new Error(`there is no function ${name}: ${FUNCTION_NAMES.join(', ')} are`);
      }
      const values = [this.sum()];
      while (this.takes(',')) {
        values.push(this.sum());
      }
      this.close();
      return does(...values);
    }
    if (this.takes('(')) {
      const value = this.sum();
      this.close();
      return value;
    }
    throw new Error(
      this.kind === 'end' ? 'it ends where a number or a name is expected' : `"${this.token}" is not expected there`,
    );
  }
  private close(): void {
    if (!this.takes(')')) {
      throw new Error('a bracket is not closed');
    }
  }
}
/** What a formula comes to. Throws, in words, where it cannot be worked out. */
export const worked = (formula: string, named: (name: string) => number): number =>
  tidy(new Formula(formula.replace(/^\s*=/, ''), named).whole());
/** The names a formula uses. */
export const namesIn = (formula: string): string[] =>
  [...formula.matchAll(/[A-Za-z_]\w*/g)].map(one => one[0]).filter(name => !Object.hasOwn(FUNCTIONS, name));
/** A formula in which one name has become another. */
export const renamedIn = (formula: string, from: string, to: string): string =>
  formula.replace(/[A-Za-z_]\w*/g, name => (name === from ? to : name));

/* ---- parameters ---- */

export interface Parameter {
  readonly name: string;
  /** in meters where it is a length */
  readonly value: number;
  readonly length: boolean;
  /** without the = it is written with */
  readonly formula?: string;
  readonly error?: string;
}
export const isParameterName = (name: string): boolean =>
  /^[A-Za-z_]\w*$/.test(name) && !Object.hasOwn(FUNCTIONS, name) && name !== STOREY_HEIGHT;

/** The parameters of a project, each with what its formula comes to now. */
export function parametersOf(model: Model): Parameter[] {
  const project = model.first('IfcProject');
  const by = unitsOf(model).length;
  const set = project && propertySetsOf(model, project).find(one => one.name === PARAMETERS);
  const said = new Map(
    (set?.properties ?? []).flatMap(one => {
      if (typeof one.value !== 'number') {
        return [];
      }
      const length = one.type.endsWith('LengthMeasure');
      return [
        [
          one.name,
          {
            name: one.name,
            value: tidy(length ? one.value * by : one.value),
            length,
            ...(one.description.startsWith('=') ? { formula: one.description.slice(1).trim() } : {}),
          },
        ] as const,
      ];
    }),
  );
  const done = new Map<string, Parameter>();
  const working = new Set<string>();
  const valueOf = (name: string): number => {
    const known = done.get(name);
    if (known) {
      return known.value;
    }
    const one = said.get(name);
    if (!one) {
      throw new Error(`there is no parameter ${name}`);
    }
    if (working.has(name)) {
      throw new Error(`${name} is worked out from itself`);
    }
    if (one.formula === undefined) {
      done.set(name, one);
      return one.value;
    }
    working.add(name);
    try {
      const value = worked(one.formula, valueOf);
      done.set(name, { ...one, value });
      return value;
    } finally {
      working.delete(name);
    }
  };
  return [...said.values()].map(one => {
    try {
      valueOf(one.name);
      return done.get(one.name) ?? one;
    } catch (error) {
      return { ...one, error: error instanceof Error ? error.message : 'it cannot be worked out' };
    }
  });
}
/** What the formulas of an element may name: the parameters, and how high its storey is. */
export function namesFor(parameters: readonly Parameter[], storeyHeight: number | undefined): (name: string) => number {
  return name => {
    if (name === STOREY_HEIGHT) {
      if (storeyHeight === undefined) {
        throw new Error('it stands on no storey');
      }
      return storeyHeight;
    }
    const found = parameters.find(one => one.name === name);
    if (!found) {
      throw new Error(`there is no parameter ${name}`);
    }
    if (found.error) {
      throw new Error(`the parameter ${name} has no value: ${found.error}`);
    }
    return found.value;
  };
}
/** Writes a parameter down: its value, or its formula with what that comes to. */
export function writeParameter(model: Model, project: Entity, one: Omit<Parameter, 'error'>): void {
  setProperty(model, project, PARAMETERS, one.name, tidy(one.length ? one.value / unitsOf(model).length : one.value), {
    type: one.length ? 'IfcLengthMeasure' : 'IfcReal',
    description: one.formula === undefined ? '' : `=${one.formula}`,
  });
}

/* ---- the measures that follow a formula ---- */

/** The formulas of an element or a type, by the measure each is of. */
export const formulasOf = (model: Model, object: Entity | undefined): Map<string, string> =>
  new Map(
    (object ? propertySetsOf(model, object) : [])
      .filter(one => one.name === FORMULAS)
      .flatMap(one => one.properties)
      .flatMap(one => (one.value === undefined ? [] : [[one.name, String(one.value)] as const])),
  );
/** Keeps the formula a measure of an element or a type follows, or takes it away. */
export function writeFormula(model: Model, object: Entity, measure: string, formula: string | undefined): void {
  if (formula === undefined) {
    removeProperty(model, object, FORMULAS, measure);
  } else {
    setProperty(model, object, FORMULAS, measure, formula, { type: 'IfcText' });
  }
}

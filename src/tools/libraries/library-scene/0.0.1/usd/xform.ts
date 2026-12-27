/* Where a prim of a USD layer stands: its xformOpOrder and the operations it names, read as what each does, at a time
   where one of them has values over time. A prim whose order is translate, rotateXYZ and scale, each at most once and in
   that order, is `simple`: it is the one the Properties and the handles of the viewport write. Angles are in degrees,
   as USD keeps them. Nothing here knows a page. */
import { eachPrim } from './read-usd';
import {
  metaOf,
  numbersOf,
  propertyOf,
  textsOf,
  type UsdLayer,
  type UsdPrim,
  type UsdProperty,
  type UsdValue,
} from './read';

export type Vec3 = readonly [number, number, number];
export type XformOp =
  | { readonly op: 'translate' | 'scale'; readonly value: Vec3; readonly inverse: boolean }
  /* turned about X, Y and Z by these degrees, applied in the order of the letters of `order` */
  | { readonly op: 'rotate'; readonly order: string; readonly value: Vec3; readonly inverse: boolean }
  /* a quaternion as USD writes it: w first */
  | { readonly op: 'orient'; readonly value: readonly [number, number, number, number]; readonly inverse: boolean }
  /* sixteen numbers, row by row, as USD writes a matrix4d (its vectors are rows) */
  | { readonly op: 'transform'; readonly value: readonly number[]; readonly inverse: boolean };

export interface Simple {
  readonly translate: Vec3;
  readonly rotate: Vec3;
  readonly scale: Vec3;
}
export interface Transform {
  readonly ops: readonly XformOp[];
  /* what it comes to where it is written the simple way, or is not written at all */
  readonly simple?: Simple;
  /* the names of the order that name no property of the prim, or one that cannot be read */
  readonly missing: readonly string[];
  /* the times any of its operations has a value at, where one has */
  readonly times: readonly number[];
}
export const SIMPLE_ORDER = ['xformOp:translate', 'xformOp:rotateXYZ', 'xformOp:scale'] as const;
export const AT_REST: Simple = { translate: [0, 0, 0], rotate: [0, 0, 0], scale: [1, 1, 1] };

/** The value of a property at a time: between its samples where it has them, else what it says. */
export function valueAt(property: UsdProperty | undefined, time: number | undefined): UsdValue | undefined {
  const samples = property?.samples;
  if (!samples?.length || time === undefined) {
    return property?.value ?? samples?.[0]?.value;
  }
  const first = samples[0];
  const last = samples[samples.length - 1];
  if (!first || !last) {
    return undefined;
  }
  if (time <= first.time) {
    return first.value;
  }
  if (time >= last.time) {
    return last.value;
  }
  for (let index = 1; index < samples.length; index++) {
    const before = samples[index - 1];
    const after = samples[index];
    if (before && after && time <= after.time) {
      const from = numbersOf(before.value);
      const to = numbersOf(after.value);
      if (!from || !to || from.length !== to.length || after.time === before.time) {
        return before.value;
      }
      const share = (time - before.time) / (after.time - before.time);
      const between = from.map((one, at) => one + ((to[at] ?? one) - one) * share);
      return between.length === 1 ? (between[0] ?? 0) : { tuple: between };
    }
  }
  return last.value;
}
/* the property of a prim that holds values over time where it has one, else the one that says a value */
export function animated(prim: UsdPrim, name: string): UsdProperty | undefined {
  return prim.properties.find(one => one.name === name && one.written === 'timeSamples') ?? propertyOf(prim, name);
}
const three = (numbers: readonly number[] | undefined): Vec3 | undefined =>
  numbers?.length === 3 && numbers.every(Number.isFinite)
    ? [numbers[0] ?? 0, numbers[1] ?? 0, numbers[2] ?? 0]
    : undefined;

/** How a prim is placed, at a time where it moves. */
export function transformOf(prim: UsdPrim, time?: number): Transform {
  const order = textsOf(propertyOf(prim, 'xformOpOrder')?.value);
  const ops: XformOp[] = [];
  const missing: string[] = [];
  const times = new Set<number>();
  for (const said of order) {
    const inverse = said.startsWith('!invert!');
    const name = inverse ? said.slice(8) : said;
    if (name === '!resetXformStack!') {
      continue;
    }
    const property = animated(prim, name);
    for (const sample of property?.samples ?? []) {
      times.add(sample.time);
    }
    const numbers = numbersOf(valueAt(property, time));
    const what = name.split(':')[1] ?? '';
    const vector = three(numbers);
    if (what === 'translate' && vector) {
      ops.push({ op: 'translate', value: vector, inverse });
    } else if (what === 'scale' && vector) {
      ops.push({ op: 'scale', value: vector, inverse });
    } else if (/^rotate[XYZ]{3}$/.test(what) && vector) {
      ops.push({ op: 'rotate', order: what.slice(6), value: vector, inverse });
    } else if (/^rotate[XYZ]$/.test(what) && numbers?.length === 1) {
      const axis = what.slice(6);
      const angle = numbers[0] ?? 0;
      ops.push({
        op: 'rotate',
        order: axis,
        value: [axis === 'X' ? angle : 0, axis === 'Y' ? angle : 0, axis === 'Z' ? angle : 0],
        inverse,
      });
    } else if (what === 'orient' && numbers?.length === 4) {
      ops.push({ op: 'orient', value: [numbers[0] ?? 1, numbers[1] ?? 0, numbers[2] ?? 0, numbers[3] ?? 0], inverse });
    } else if (what === 'transform' && numbers?.length === 16) {
      ops.push({ op: 'transform', value: numbers, inverse });
    } else {
      missing.push(name);
    }
  }
  const isSimple =
    !missing.length &&
    order.every(name => (SIMPLE_ORDER as readonly string[]).includes(name)) &&
    new Set(order).size === order.length &&
    order.every(
      (name, at) => at === 0 || SIMPLE_ORDER.indexOf(name as never) > SIMPLE_ORDER.indexOf(order[at - 1] as never),
    );
  const of = (op: string): Vec3 | undefined => ops.find(one => one.op === op)?.value as Vec3 | undefined;
  return {
    ops,
    ...(isSimple
      ? {
          simple: {
            translate: of('translate') ?? AT_REST.translate,
            rotate: of('rotate') ?? AT_REST.rotate,
            scale: of('scale') ?? AT_REST.scale,
          },
        }
      : {}),
    missing,
    times: [...times].sort((one, other) => one - other),
  };
}

/* ---- the time of a stage ---- */

export interface Timing {
  /* the time codes the stage starts and ends at, and how many of them pass in a second */
  readonly start: number;
  readonly end: number;
  readonly perSecond: number;
  /* whether anything of the layer has values over time */
  readonly moves: boolean;
}
/** The time of a layer: what it says of its start, its end and its time codes a second, and else what its time
    samples span, at 24 a second. */
export function timingOf(layer: UsdLayer): Timing {
  const said = (name: string): number | undefined => {
    const value = metaOf(layer.metadata, name)?.value;
    return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
  };
  let first = Infinity;
  let last = -Infinity;
  for (const prim of eachPrim(layer)) {
    for (const property of prim.properties) {
      for (const sample of property.samples ?? []) {
        first = Math.min(first, sample.time);
        last = Math.max(last, sample.time);
      }
    }
  }
  const moves = first <= last;
  const start = said('startTimeCode') ?? (moves ? first : 0);
  const perSecond = said('timeCodesPerSecond') ?? said('framesPerSecond') ?? 24;
  return {
    start,
    end: Math.max(start, said('endTimeCode') ?? (moves ? last : 0)),
    perSecond: perSecond > 0 ? perSecond : 24,
    moves,
  };
}
/** The time code a number of seconds after the start of a stage, as a layer writes it. */
export const codeAfter = (timing: Timing, seconds: number): number =>
  Math.round((timing.start + seconds * timing.perSecond) * 1e4) / 1e4;

/* What changes a USD layer: each change is a splice of its text, so every line a change is not about stays as the
   program that wrote the file left it, with its comments and its order. A change answers the text afterwards; one that
   cannot be made throws an Error whose sentence says why, and changes nothing. A prim written inside a variant is
   changed as text alone. Nothing here knows a page. */
import {
  type UsdLayer,
  type UsdPrim,
  type UsdProperty,
  type UsdSample,
  type UsdValue,
  metaOf,
  numbersOf,
} from './read';
import {
  type Edited,
  INDENT,
  assetSaid,
  indentAt,
  newline,
  numberSaid,
  primAt,
  readable,
  setLayerMeta,
  splice,
  textSaid,
  tupleSaid,
} from './prims';
import { AT_REST, SIMPLE_ORDER, type Simple, type Vec3, animated, timingOf, transformOf, valueAt } from './xform';
import { type Written, setPrimMeta, setProperty } from './materials';
import { eachPrim, nameOfPath, readUsd } from './read-usd';
export {
  type Edited,
  numberSaid,
  tupleSaid,
  textSaid,
  assetSaid,
  freeName,
  type NewPrim,
  addPrim,
  topmost,
  removePrims,
  renamePrim,
  duplicatePrim,
  setLayerMeta,
} from './prims';
export { movePrim, type Written, setProperty, setPrimMeta, materialPicture, setMaterialPicture } from './materials';

/* ---- values over time ---- */

/* two times are one moment where they differ by less than a layer writes */
const sameTime = (one: number, other: number): boolean => Math.abs(one - other) < 5e-7;
/* a value of numbers as a layer writes it; nothing for what is none */
function valueSaid(value: UsdValue | undefined): string | undefined {
  const numbers = numbersOf(value);
  if (!numbers?.length) {
    return undefined;
  }
  return typeof value === 'number' ? numberSaid(value) : tupleSaid(numbers);
}
function samplesSaid(
  text: string,
  indent: string,
  samples: ReadonlyArray<readonly [time: number, said: string]>,
): string {
  const nl = newline(text);
  return `{${nl}${samples.map(([time, said]) => `${indent}${INDENT}${numberSaid(time)}: ${said},${nl}`).join('')}${indent}}`;
}
function saidOf(prim: UsdPrim, property: UsdProperty): Array<[number, string]> {
  return (property.samples ?? []).map((sample: UsdSample): [number, string] => {
    const said = valueSaid(sample.value);
    if (said === undefined) {
      throw new Error(
        `The time samples of ${property.name} of "${prim.name}" are no numbers: change them in the text of the file.`,
      );
    }
    return [sample.time, said];
  });
}
/* the statement of a property written anew as a value or as time samples, with what stands around its name kept */
function restated(text: string, property: UsdProperty, moving: boolean, said: string): string {
  const end = property.valueSpan?.end ?? property.span.end;
  const head = text.slice(property.span.start, property.valueSpan?.start ?? property.span.end);
  const at = head.lastIndexOf(property.name);
  const before = at < 0 ? head : head.slice(0, at);
  return splice(
    text,
    { start: property.span.start, end },
    `${before}${property.name}${moving ? '.timeSamples' : ''} = ${said}`,
  );
}

/** The times a property of a prim has a value at, in their order; none where it does not change over time. */
export const keyTimes = (prim: UsdPrim, name: string): number[] =>
  (animated(prim, name)?.samples ?? []).map(sample => sample.time);

/** Sets what a property of a prim is at a time: a key. A property that said one value says it over time from then
    on, with this one key. */
export function setKey(
  text: string,
  path: string,
  { type, name }: Written,
  time: number,
  value: number | readonly number[],
): Edited {
  if (!Number.isFinite(time)) {
    throw new Error('A key is at a time, which is a number.');
  }
  const layer = readable(text);
  const prim = primAt(layer, path);
  const said = typeof value === 'number' ? numberSaid(value) : tupleSaid(value);
  const has = animated(prim, name);
  const done = { paths: [path] };
  if (!has) {
    return setProperty(
      text,
      path,
      { type, name: `${name}.timeSamples` },
      samplesSaid(text, indentAt(text, prim.span.start) + INDENT, [[time, said]]),
    );
  }
  if (has.written === 'connect' || has.targets) {
    throw new Error(`${name} of "${prim.name}" is connected to another prim and holds no value of its own.`);
  }
  const samples = saidOf(prim, has).filter(([at]) => !sameTime(at, time));
  samples.push([time, said]);
  samples.sort((one, other) => one[0] - other[0]);
  return { text: restated(text, has, true, samplesSaid(text, indentAt(text, has.span.start), samples)), ...done };
}

/** Takes the key of a property at a time away. With its last key the property says that value from then on. */
export function removeKey(text: string, path: string, name: string, time: number): Edited {
  const layer = readable(text);
  const prim = primAt(layer, path);
  const has = animated(prim, name);
  const done = { paths: [path] };
  if (has?.written !== 'timeSamples' || !has.samples?.some(sample => sameTime(sample.time, time))) {
    throw new Error(`${name} of "${prim.name}" has no key at ${numberSaid(time)}.`);
  }
  const all = saidOf(prim, has);
  const samples = all.filter(([at]) => !sameTime(at, time));
  return {
    text: samples.length
      ? restated(text, has, true, samplesSaid(text, indentAt(text, has.span.start), samples))
      : restated(text, has, false, all[0]?.[1] ?? '0'),
    ...done,
  };
}

/** Makes a property that changes over time say one value: the one it has at a time. */
export function holdStill(text: string, path: string, name: string, time: number): Edited {
  const layer = readable(text);
  const prim = primAt(layer, path);
  const has = animated(prim, name);
  if (has?.written !== 'timeSamples') {
    return { text, paths: [path] };
  }
  const said = valueSaid(valueAt(has, time));
  if (said === undefined) {
    throw new Error(
      `The time samples of ${name} of "${prim.name}" are no numbers: change them in the text of the file.`,
    );
  }
  return { text: restated(text, has, false, said), paths: [path] };
}

/* ---- where a prim stands ---- */

const PLACED = [
  ['xformOp:translate', 'double3', 'translate'],
  ['xformOp:rotateXYZ', 'float3', 'rotate'],
  ['xformOp:scale', 'float3', 'scale'],
] as const;
function simpleAt(prim: UsdPrim, time?: number): Simple {
  const { simple } = transformOf(prim, time);
  if (!simple) {
    throw new Error(
      `"${prim.name}" is placed in another way than by translate, rotateXYZ and scale: change it in the text of the file.`,
    );
  }
  return simple;
}
/* writes the order of the operations a prim is placed by, as they are written now */
function ordered(text: string, path: string): string {
  const prim = primAt(readable(text), path);
  const order = SIMPLE_ORDER.filter(name => !!animated(prim, name));
  return setProperty(
    text,
    path,
    { type: 'token[]', name: 'xformOpOrder', uniform: true },
    order.length ? `[${order.map(textSaid).join(', ')}]` : null,
  ).text;
}

/** Places a prim: where it is, how it is turned (degrees about X, Y and Z) and how large it is. Only a prim whose
    transform is written as translate, rotateXYZ and scale, or not at all, is placed so; what is not given stays. A
    prim that moves over time is placed at a time, which sets a key of what is given there. */
export function placePrim(text: string, path: string, to: Partial<Simple>, time?: number): Edited {
  const layer = readable(text);
  const prim = primAt(layer, path);
  const simple = simpleAt(prim, time);
  if (transformOf(prim).times.length && time === undefined) {
    throw new Error(`"${prim.name}" moves over time: say the time at which it is placed.`);
  }
  const next: Simple = { ...simple, ...to };
  const same = (one: Vec3, other: Vec3): boolean => one.every((value, at) => Math.abs(value - (other[at] ?? 0)) < 1e-9);
  let now = text;
  for (const [name, fallback, part] of PLACED) {
    const has = animated(prim, name);
    const type = has?.type ?? fallback;
    if (has?.written === 'timeSamples') {
      if (to[part] && time !== undefined) {
        now = setKey(now, path, { type, name }, time, next[part]).text;
      }
    } else if (has || !same(next[part], AT_REST[part])) {
      /* an operation at rest is not written anew, and one that is written stays, at its new value */
      now = setProperty(now, path, { type, name }, tupleSaid(next[part])).text;
    }
  }
  return { text: ordered(now, path), paths: [path] };
}

/** Sets a key of where a prim is, how it is turned and how large it is, at a time: as it is there, or as given. From
    then on the prim moves over time. */
export function keyPlace(text: string, path: string, time: number, to: Partial<Simple> = {}): Edited {
  const prim = primAt(readable(text), path);
  const next: Simple = { ...simpleAt(prim, time), ...to };
  let now = text;
  for (const [name, fallback, part] of PLACED) {
    now = setKey(now, path, { type: animated(prim, name)?.type ?? fallback, name }, time, next[part]).text;
  }
  return { text: timed(ordered(now, path), time), paths: [path] };
}
/* a layer that says no end of its time gets one with its first keys: two seconds, or as far as its keys reach */
function timed(text: string, time: number): string {
  const layer = readUsd(text);
  if (metaOf(layer.metadata, 'endTimeCode')) {
    return text;
  }
  const { start, end, perSecond } = timingOf(layer);
  const from = Math.min(start, time, metaOf(layer.metadata, 'startTimeCode') ? start : 0);
  const withStart = setLayerMeta(text, 'startTimeCode', numberSaid(from)).text;
  return setLayerMeta(withStart, 'endTimeCode', numberSaid(Math.max(end, time, from + 2 * perSecond))).text;
}
/** Takes the keys of where a prim is, how it is turned and how large it is at a time away. */
export function unkeyPlace(text: string, path: string, time: number): Edited {
  const prim = primAt(readable(text), path);
  const names = SIMPLE_ORDER.filter(name => keyTimes(prim, name).some(at => sameTime(at, time)));
  if (!names.length) {
    throw new Error(`"${prim.name}" has no key at ${numberSaid(time)}.`);
  }
  let now = text;
  for (const name of names) {
    now = removeKey(now, path, name, time).text;
  }
  return { text: now, paths: [path] };
}
/** Makes a prim that moves over time stand still, as it is at a time. */
export function stillPlace(text: string, path: string, time: number): Edited {
  let now = text;
  for (const name of SIMPLE_ORDER) {
    now = holdStill(now, path, name, time).text;
  }
  return { text: now, paths: [path] };
}
export { SIMPLE_ORDER };

/** Has a prim show a file: a model (.gltf, .glb) or another USD layer, with a prim of it where one is named; '' takes
    what it shows away. */
export function referTo(text: string, path: string, asset: string, prim?: string): Edited {
  const layer = readable(text);
  const has = metaOf(primAt(layer, path).metadata, 'references');
  if (!asset) {
    return setPrimMeta(text, path, 'references', null);
  }
  return setPrimMeta(text, path, 'references', assetSaid(asset, prim), has ? undefined : 'prepend');
}

/** The names of every prim of a layer, for a caller that lists them. */
export const pathsOf = (layer: UsdLayer): string[] => eachPrim(layer).map(prim => prim.path);
export { nameOfPath };

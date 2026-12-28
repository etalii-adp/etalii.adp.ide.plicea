/* What the agent is told of a USD scene, and how it names a prim, a place and a time. */
import type { AgentDone, AgentParameter } from '../../../../../core/platform/service/agent';
import { readUsd } from '../usd/read-usd';
import { filesNamed, layerFindings } from '../usd/findings';
import { type Edited, numberSaid, textSaid } from '../usd/prims';
import { type UsdPrim, assetsOf, metaOf, numbersOf, propertyOf, textsOf } from '../usd/read';
import { type Simple, transformOf } from '../usd/xform';
import { PRIM_TYPES, labelOf } from '../usd/schema';
import { placePrim } from '../usd/edit';
import { setPrimMeta } from '../usd/materials';

export type Args = Readonly<Record<string, unknown>>;
const three = (description: string): AgentParameter => ({
  type: 'array',
  items: { type: 'number' },
  minItems: 3,
  maxItems: 3,
  description,
});
/* An argument of the agent that is three numbers. */
export function threeArg(args: Args, name: string): [number, number, number] | undefined {
  const value = args[name];
  if (value === undefined || value === null) {
    return undefined;
  }
  if (
    Array.isArray(value) &&
    value.length === 3 &&
    value.every(one => typeof one === 'number' && Number.isFinite(one))
  ) {
    return [value[0] as number, value[1] as number, value[2] as number];
  }
  throw new Error(`${name} is three numbers.`);
}
/* An argument of the agent that is a colour as shares of one. */
export function sharesArg(args: Args, name: string, count: number): number[] | undefined {
  const value = args[name];
  if (value === undefined || value === null) {
    return undefined;
  }
  if (
    Array.isArray(value) &&
    value.length === count &&
    value.every(one => typeof one === 'number' && one >= 0 && one <= 1)
  ) {
    return value as number[];
  }
  throw new Error(`${name} is ${count} numbers from 0 to 1.`);
}
export const round = (value: number): number => Math.round(value * 1000) / 1000;
export const triple = (values: readonly number[]): string => `(${values.map(round).join(', ')})`;
const MOST_LINES = 400;
export const cut = (lines: string[]): string =>
  lines.length > MOST_LINES
    ? [...lines.slice(0, MOST_LINES), `(${lines.length - MOST_LINES} more lines are left out)`].join('\n')
    : lines.join('\n');

/* ---- USD ---- */

export const PRIM: AgentParameter = {
  type: 'string',
  description: 'A prim, by its path as read_scene lists it, as /World/Pump.',
};
export const usdWrong = (text: string): string => {
  const layer = readUsd(text);
  const found = [
    ...layer.findings,
    ...(layer.findings.some(one => one.severity === 'error') ? [] : layerFindings(layer)),
  ];
  return found.length
    ? `\nWhat is wrong in the file:\n${found
        .slice(0, 20)
        .map(one => `- line ${one.line}: ${one.message}`)
        .join('\n')}`
    : '';
};
export const usdDone = (edited: Edited, said: string, label: string): AgentDone<string> => ({
  said: `${said}${edited.paths.length ? ` ${edited.paths.join(', ')}` : ''}.${usdWrong(edited.text)}`,
  document: edited.text,
  label,
});
function primLine(prim: UsdPrim, depth: number): string {
  const said: string[] = [];
  const transform = transformOf(prim);
  const simple = transform.simple;
  if (simple) {
    if (simple.translate.some(one => one !== 0)) {
      said.push(`at ${triple(simple.translate)}`);
    }
    if (simple.rotate.some(one => one !== 0)) {
      said.push(`turned ${triple(simple.rotate)}`);
    }
    if (simple.scale.some(one => one !== 1)) {
      said.push(`scaled ${triple(simple.scale)}`);
    }
  }
  if (transform.times.length) {
    said.push(
      `moves over time, with keys at ${transform.times.slice(0, 12).map(numberSaid).join(', ')}${transform.times.length > 12 ? ' and more' : ''}`,
    );
  }
  const files = ['references', 'payload'].flatMap(name => assetsOf(metaOf(prim.metadata, name)?.value));
  if (files.length) {
    said.push(`refers to ${files.map(one => one.asset + (one.prim ? `<${one.prim}>` : '')).join(', ')}`);
  }
  const apis = textsOf(metaOf(prim.metadata, 'apiSchemas')?.value);
  if (apis.length) {
    said.push(`has ${apis.join(', ')}`);
  }
  const mass = propertyOf(prim, 'physics:mass')?.value;
  if (typeof mass === 'number') {
    said.push(`mass ${mass} kg`);
  }
  const bound = propertyOf(prim, 'material:binding')?.targets?.[0];
  if (bound) {
    said.push(`material ${bound}`);
  }
  for (const [name, attribute] of Object.entries(PRIM_TYPES[prim.type]?.attributes ?? {})) {
    const value = propertyOf(prim, name)?.value;
    if (attribute.label && (typeof value === 'number' || typeof value === 'string') && name !== 'visibility') {
      said.push(`${name} ${value}`);
    }
  }
  const colour = numbersOf(
    propertyOf(prim, 'primvars:displayColor')?.value ?? propertyOf(prim, 'inputs:diffuseColor')?.value,
  );
  if (colour?.length === 3) {
    said.push(`colour ${triple(colour)}`);
  }
  if (textsOf(propertyOf(prim, 'visibility')?.value)[0] === 'invisible') {
    said.push('hidden');
  }
  return `${'  '.repeat(depth)}- ${prim.path} (${prim.specifier === 'def' ? '' : `${prim.specifier} `}${labelOf(prim.type)})${said.length ? `: ${said.join('; ')}` : ''}`;
}
/* A USD scene in words. */
export function describeUsd(text: string): string {
  const layer = readUsd(text);
  const meta = (name: string): string => {
    const value = metaOf(layer.metadata, name)?.value;
    return typeof value === 'number' ? String(value) : (textsOf(value)[0] ?? '');
  };
  const lines = [
    `A USD scene (text layer). Up axis ${meta('upAxis') || 'Y'}, ${meta('metersPerUnit') || '0.01'} metres a unit, default prim ${meta('defaultPrim') || 'none'}${meta('endTimeCode') ? `, time codes ${meta('startTimeCode') || '0'} to ${meta('endTimeCode')} at ${meta('timeCodesPerSecond') || '24'} a second` : ''}.`,
    'Prims, by their paths:',
  ];
  const walk = (prims: readonly UsdPrim[], depth: number): void => {
    for (const prim of prims) {
      lines.push(primLine(prim, depth));
      walk(prim.children, depth + 1);
    }
  };
  walk(layer.prims, 0);
  const files = [...new Set(filesNamed(layer).map(one => `${one.asset} (${one.as})`))];
  if (files.length) {
    lines.push('Files it refers to:', ...files.map(one => `- ${one}`));
  }
  return cut(lines) + usdWrong(text);
}
/* the properties a new prim of a type starts with, so that it shows */
export const STARTS: Readonly<Record<string, readonly string[]>> = {
  Cube: ['double size = 1'],
  Sphere: ['double radius = 0.5'],
  Cylinder: ['double radius = 0.5', 'double height = 1', 'uniform token axis = "Y"'],
  Cone: ['double radius = 0.5', 'double height = 1', 'uniform token axis = "Y"'],
  Capsule: ['double radius = 0.25', 'double height = 1', 'uniform token axis = "Y"'],
  Camera: ['float focalLength = 35'],
  DistantLight: ['float inputs:intensity = 3'],
  SphereLight: ['float inputs:intensity = 30', 'float inputs:radius = 0.1'],
  DomeLight: ['float inputs:intensity = 1'],
};
/* where the arguments say a prim is, how it is turned and how large it is: only what is given */
export function placeArgs(args: Args): Partial<Simple> {
  const position = threeArg(args, 'position');
  const rotation = threeArg(args, 'rotation');
  const scale = threeArg(args, 'scale');
  return {
    ...(position ? { translate: position } : {}),
    ...(rotation ? { rotate: rotation } : {}),
    ...(scale ? { scale } : {}),
  };
}
/* An argument of the agent that is a time code. */
export function timeArg(args: Args, required: boolean): number | undefined {
  const time = args['time'];
  if (typeof time === 'number' && Number.isFinite(time)) {
    return time;
  }
  if (required || time !== undefined) {
    throw new Error('time is a time code of the scene, a number.');
  }
  return undefined;
}
/* Where a prim stands, in words. */
export function placedIn(text: string, path: string, args: Args): Edited {
  const to = placeArgs(args);
  return Object.keys(to).length ? placePrim(text, path, to, timeArg(args, false)) : { text, paths: [path] };
}
export const TIME = {
  type: 'number',
  minimum: -1e9,
  maximum: 1e9,
  description: 'The time code: the stage counts them from its start, 24 a second unless it says another number.',
} as const;
export const PLACE = {
  position: three('Where it is, from its parent: x, y and z in the units of the scene.'),
  rotation: three('How it is turned about X, Y and Z, in degrees.'),
  scale: three('How large it is along X, Y and Z: 1 is its own size.'),
};
/* What a prim is applied, in words. */
export function withApis(text: string, path: string, wanted: Readonly<Record<string, boolean | undefined>>): Edited {
  const prim = readUsd(text).byPath.get(path);
  const now = prim ? textsOf(metaOf(prim.metadata, 'apiSchemas')?.value) : [];
  let next = [...now];
  for (const [schema, on] of Object.entries(wanted)) {
    if (on === true && !next.includes(schema)) {
      next.push(schema);
    } else if (on === false) {
      next = next.filter(one => one !== schema);
    }
  }
  return setPrimMeta(text, path, 'apiSchemas', next.length ? `[${next.map(textSaid).join(', ')}]` : null, 'prepend');
}
/* An argument of the agent that is yes or no. */
export function boolArg(args: Args, name: string): boolean | undefined {
  const value = args[name];
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value === 'boolean') {
    return value;
  }
  throw new Error(`${name} is true or false.`);
}

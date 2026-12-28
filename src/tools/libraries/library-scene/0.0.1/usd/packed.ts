/* A USD file that is no text a person writes: a crate file (.usdc, or a .usd that is one), the binary form of a layer,
   and a package (.usdz), a zip archive that holds a layer and the pictures it uses, stored as they are. Both are read
   here to look at, not to change: the prims of the layer with what each says, and the files of a package. A crate
   file is read by the parser three.js brings (MIT, crate-parser.d.ts); a layer that is text is read by this library's
   own reader (read.ts). */
import { USDCParser, type CrateSpec } from 'three/addons/loaders/usd/USDCParser.js';
import { isAsset, isNumbers, isPath, isTuple, metaOf, textsOf, type UsdPrim, type UsdValue } from './read';
import { readUsd } from './read-usd';

export type PackedForm = 'crate' | 'text' | 'package';
/* a file of a package: where its bytes are in the archive */
export interface PackageEntry {
  readonly name: string;
  readonly offset: number;
  readonly size: number;
  /* how the archive keeps it: 0 as it is, which is all a USD package may hold */
  readonly method: number;
}
export interface PackedAttribute {
  readonly name: string;
  readonly type: string;
  /* its value in a few words; '' where it says none */
  readonly said: string;
  /* how many time samples it has */
  readonly samples: number;
}
export interface PackedPrim {
  readonly path: string;
  readonly name: string;
  /* Xform, Mesh, …; '' where it says none */
  readonly type: string;
  readonly depth: number;
  readonly attributes: readonly PackedAttribute[];
}
export interface PackedFinding {
  readonly severity: 'error' | 'warning';
  readonly message: string;
  readonly line?: number;
  readonly column?: number;
}
export interface Packed {
  readonly form: PackedForm;
  /* the layer of a package, by its name in it */
  readonly layer?: string;
  readonly entries: readonly PackageEntry[];
  readonly prims: readonly PackedPrim[];
  /* what the layer says of itself: upAxis, metersPerUnit, defaultPrim and the like */
  readonly said: ReadonlyArray<readonly [name: string, value: string]>;
  readonly findings: readonly PackedFinding[];
  /* why nothing of it can be shown, where that is so */
  readonly unreadable?: string;
}

const CRATE = [0x50, 0x58, 0x52, 0x2d, 0x55, 0x53, 0x44, 0x43];
const starts = (bytes: Uint8Array, first: readonly number[], at = 0): boolean =>
  bytes.length >= at + first.length && first.every((byte, index) => bytes[at + index] === byte);
/** Whether bytes are a crate file: they start with PXR-USDC. */
export const isCrate = (bytes: Uint8Array): boolean => starts(bytes, CRATE);
/** Whether bytes are a zip archive, as a USD package is. */
export const isPackage = (bytes: Uint8Array): boolean => starts(bytes, [0x50, 0x4b, 0x03, 0x04]);
const LAYER = /\.(usd|usda|usdc)$/i;

/** The files of a package in the order they are in it, read from the head each has before its bytes. It stops at the
    first thing that is no file: the directory at the end of the archive, or where the bytes are cut off. */
export function entriesOf(bytes: Uint8Array): PackageEntry[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const entries: PackageEntry[] = [];
  let at = 0;
  while (at + 30 <= bytes.length && view.getUint32(at, true) === 0x04034b50) {
    const method = view.getUint16(at + 8, true);
    const packed = view.getUint32(at + 18, true);
    const nameLength = view.getUint16(at + 26, true);
    const extraLength = view.getUint16(at + 28, true);
    const offset = at + 30 + nameLength + extraLength;
    if (offset > bytes.length) {
      break;
    }
    const name = new TextDecoder().decode(bytes.subarray(at + 30, at + 30 + nameLength));
    entries.push({ name, offset, size: packed, method });
    at = offset + packed;
  }
  return entries;
}

/* ---- what a value says in a few words ---- */

const MOST_SAID = 60;
const number = (value: number): string => String(Math.round(value * 1e4) / 1e4 || 0);
const short = (text: string): string => (text.length > MOST_SAID ? `${text.slice(0, MOST_SAID - 1)}…` : text);
/* how many numbers one value of a type is: 3 of point3f, 2 of texCoord2f, 16 of matrix4d */
function widthOf(type: string): number {
  const digit = Number(/(\d)[dfhi]?(?:\[\])?$/.exec(type)?.[1] ?? 1) || 1;
  return type.startsWith('matrix') ? digit * digit : digit;
}
/* a value of a crate file: numbers, texts, lists of them and typed arrays, which are flat whatever their type */
function crateSaid(value: unknown, type = ''): string {
  if (value === null || value === undefined) {
    return '';
  }
  if (typeof value === 'number') {
    return number(value);
  }
  if (typeof value === 'string' || typeof value === 'boolean') {
    return String(value);
  }
  if (ArrayBuffer.isView(value)) {
    const many = value as ArrayBufferView & ArrayLike<number>;
    return many.length > 4
      ? `${Math.round(many.length / widthOf(type))} values`
      : `(${Array.from(many, number).join(', ')})`;
  }
  if (Array.isArray(value)) {
    if (value.length > 4) {
      return `${value.length} values`;
    }
    return value.every(one => typeof one === 'string')
      ? value.join(', ')
      : `(${value.map(one => crateSaid(one)).join(', ')})`;
  }
  return '';
}
/* a value of a text layer */
function textSaid(value: UsdValue | undefined): string {
  if (value === undefined || value === null) {
    return '';
  }
  if (typeof value === 'number') {
    return number(value);
  }
  if (typeof value === 'string' || typeof value === 'boolean') {
    return String(value);
  }
  if (isAsset(value)) {
    return value.asset;
  }
  if (isPath(value)) {
    return value.path;
  }
  if (isNumbers(value)) {
    return value.numbers.length > 4
      ? `${value.numbers.length / (value.width || 1)} values`
      : `(${value.numbers.map(number).join(', ')})`;
  }
  if (isTuple(value)) {
    return `(${value.tuple.map(textSaid).join(', ')})`;
  }
  if (Array.isArray(value)) {
    return value.length > 4 ? `${value.length} values` : (value as readonly UsdValue[]).map(textSaid).join(', ');
  }
  return '';
}

/* ---- a crate file ---- */

const PRIM_SPEC = 6;
const names = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((one): one is string => typeof one === 'string') : [];
const SAID = [
  ['upAxis', 'Up axis'],
  ['metersPerUnit', 'Metres a unit'],
  ['defaultPrim', 'Default prim'],
  ['startTimeCode', 'Starts at time code'],
  ['endTimeCode', 'Ends at time code'],
  ['timeCodesPerSecond', 'Time codes a second'],
  ['documentation', 'Says'],
] as const;
/* how many prims are listed: a layer of a scanned city has more than an outline shows */
const MOST_PRIMS = 5000;

function crateRead(bytes: Uint8Array): Pick<Packed, 'prims' | 'said' | 'findings' | 'unreadable'> {
  let specs: Readonly<Record<string, CrateSpec>>;
  try {
    const whole = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    specs = new USDCParser().parseData(whole).specsByPath;
  } catch (error) {
    const why = (error instanceof Error ? error.message : String(error)).replace(/^THREE\.USDCParser: /, '');
    return { prims: [], said: [], findings: [], unreadable: `The crate file cannot be read: ${why}` };
  }
  const prims: PackedPrim[] = [];
  const walk = (parent: string, depth: number): void => {
    for (const name of names(specs[parent || '/']?.fields.primChildren)) {
      const path = `${parent}/${name}`;
      const spec = specs[path];
      if (!spec || spec.specType !== PRIM_SPEC || prims.length >= MOST_PRIMS) {
        continue;
      }
      prims.push({
        path,
        name,
        type: typeof spec.fields.typeName === 'string' ? spec.fields.typeName : '',
        depth,
        attributes: names(spec.fields.properties).map(property => {
          const fields = specs[`${path}.${property}`]?.fields ?? {};
          const samples = fields.timeSamples as { times?: ArrayLike<number> } | undefined;
          const targets = names(fields.targetPaths ?? fields.connectionPaths);
          return {
            name: property,
            type: typeof fields.typeName === 'string' ? fields.typeName : targets.length ? 'rel' : '',
            said: short(
              targets.length
                ? targets.join(', ')
                : crateSaid(fields.default, typeof fields.typeName === 'string' ? fields.typeName : ''),
            ),
            samples: samples?.times?.length ?? 0,
          };
        }),
      });
      walk(path, depth + 1);
    }
  };
  walk('', 0);
  const root = specs['/']?.fields ?? {};
  const said = SAID.flatMap(([field, label]) => {
    const value = crateSaid(root[field]);
    return value ? [[label, value] as const] : [];
  });
  const findings: PackedFinding[] =
    prims.length >= MOST_PRIMS
      ? [{ severity: 'warning', message: `The layer has more prims than the ${MOST_PRIMS} that are listed here` }]
      : [];
  return { prims, said, findings };
}

/* ---- a layer that is text ---- */

function textRead(text: string): Pick<Packed, 'prims' | 'said' | 'findings' | 'unreadable'> {
  const layer = readUsd(text);
  const prims: PackedPrim[] = [];
  const walk = (children: readonly UsdPrim[], depth: number): void => {
    for (const prim of children) {
      if (prims.length >= MOST_PRIMS) {
        return;
      }
      prims.push({
        path: prim.path,
        name: prim.name,
        type: prim.type,
        depth,
        attributes: prim.properties.map(property => ({
          name: property.name,
          type: property.type + (property.array ? '[]' : ''),
          said: short(property.targets?.length ? property.targets.join(', ') : textSaid(property.value)),
          samples: property.samples?.length ?? 0,
        })),
      });
      walk(prim.children, depth + 1);
    }
  };
  walk(layer.prims, 0);
  const said = SAID.flatMap(([field, label]) => {
    const meta = metaOf(layer.metadata, field);
    const value = meta ? (textsOf(meta.value)[0] ?? textSaid(meta.value)) : '';
    return value ? [[label, value] as const] : [];
  });
  const errors = layer.findings.filter(one => one.severity === 'error');
  return {
    prims,
    said,
    findings: layer.findings.map(({ severity, message, line, column }) => ({ severity, message, line, column })),
    ...(errors.length && !prims.length ? { unreadable: `The layer cannot be read: ${errors[0]?.message ?? ''}` } : {}),
  };
}

/* a layer by its bytes: a crate file, or text */
const layerRead = (bytes: Uint8Array): Pick<Packed, 'prims' | 'said' | 'findings' | 'unreadable'> =>
  isCrate(bytes) ? crateRead(bytes) : textRead(new TextDecoder().decode(bytes));

/** A USD file that is a crate file, a package or text, read to look at. It never throws: what cannot be read says
    why. */
export function readPacked(bytes: Uint8Array): Packed {
  if (!bytes.length) {
    return { form: 'crate', entries: [], prims: [], said: [], findings: [], unreadable: 'The file is empty.' };
  }
  if (!isPackage(bytes)) {
    return { form: isCrate(bytes) ? 'crate' : 'text', entries: [], ...layerRead(bytes) };
  }
  const entries = entriesOf(bytes);
  const findings: PackedFinding[] = [];
  const [first] = entries;
  const packed = entries.filter(entry => entry.method !== 0);
  if (packed.length) {
    findings.push({
      severity: 'error',
      message: `A USD package keeps its files as they are, and ${packed.length === 1 ? `"${packed[0]?.name ?? ''}" is` : `${packed.length} of its files are`} compressed`,
    });
  }
  const askew = entries.filter(entry => entry.offset % 64 !== 0);
  if (askew.length) {
    findings.push({
      severity: 'warning',
      message: `The files of a USD package start at a multiple of 64 bytes, and ${askew.length === 1 ? `"${askew[0]?.name ?? ''}" does` : `${askew.length} of its files do`} not: some programs refuse it`,
    });
  }
  if (!first || !LAYER.test(first.name)) {
    const none = first
      ? `The first file of a USD package is its layer, and this one starts with "${first.name}"`
      : 'The package holds no file';
    return {
      form: 'package',
      entries,
      prims: [],
      said: [],
      findings: [{ severity: 'error', message: none }, ...findings],
      unreadable: `${none}.`,
    };
  }
  if (first.method !== 0) {
    return {
      form: 'package',
      layer: first.name,
      entries,
      prims: [],
      said: [],
      findings,
      unreadable: 'The layer of the package is compressed, which a USD package does not allow.',
    };
  }
  const read = layerRead(bytes.subarray(first.offset, first.offset + first.size));
  return { form: 'package', layer: first.name, entries, ...read, findings: [...findings, ...read.findings] };
}

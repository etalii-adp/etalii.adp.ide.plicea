/* What is wrong in a USD layer beside what keeps it from being read (read.ts): where it does not say what OpenUSD's
   schemas say (schema.ts), names something that is not there, or holds a mesh whose numbers do not fit each other.
   Each finding has its line. The files a layer names are looked for with `beside`, which answers whether a file is
   there, and the text of a USD layer; where nothing can look, they are not checked. Nothing here knows a page. */
import {
  assetsOf,
  isNumbers,
  metaOf,
  numbersOf,
  propertyOf,
  textsOf,
  type UsdFinding,
  type UsdLayer,
  type UsdMeta,
  type UsdPrim,
  type UsdProperty,
} from './read';
import { eachPrim, readUsd } from './read-usd';
import {
  API_SCHEMAS,
  BINARY_ENDINGS,
  IMAGEABLE,
  KINDS,
  PRIM_TYPES,
  READ_ENDINGS,
  UP_AXES,
  type Attribute,
} from './schema';
import { transformOf } from './xform';
import { asText } from '../../../../../core/platform/texts/as-text';

export interface Beside {
  /* whether a file is there, by its path from the folder the layer is in */
  readonly has: (path: string) => Promise<boolean>;
  /* the text of a file that is one */
  readonly text: (path: string) => Promise<string | undefined>;
}
const MOST = 100;
const endingOf = (path: string): string => /\.[A-Za-z0-9]+$/.exec(path)?.[0].toLowerCase() ?? '';
/** Whether the name of a file leads out of the project or onto the network, where nothing is read. */
export const leavesProject = (asset: string): boolean => /^[a-z][a-z0-9+.-]*:|^\/|^\\|^[A-Za-z]:[\\/]/.test(asset);
/** A path from the folder of a layer as the storage takes it: ./ taken off, \ as /. */
export const relative = (asset: string): string => asset.replace(/\\/g, '/').replace(/^(\.\/)+/, '');

/** What is wrong in a layer by itself: its metadata, its prims and their properties, without the files it names. */
export function layerFindings(layer: UsdLayer): UsdFinding[] {
  const found: UsdFinding[] = [...layer.findings];
  const lines = lineFinder(layer.text);
  const say = (severity: 'error' | 'warning', message: string, at: number, prim?: string): void => {
    if (found.length < MOST) {
      found.push({ severity, message, ...lines(at), ...(prim ? { prim } : {}) });
    }
  };
  /* the layer's own metadata */
  const upAxis = metaOf(layer.metadata, 'upAxis');
  if (upAxis && !(UP_AXES as readonly unknown[]).includes(upAxis.value)) {
    say('error', `upAxis is "Y" or "Z", not ${JSON.stringify(upAxis.value)}`, upAxis.valueSpan.start);
  }
  const meters = metaOf(layer.metadata, 'metersPerUnit');
  if (meters && !(typeof meters.value === 'number' && meters.value > 0)) {
    say('error', 'metersPerUnit is a number above 0', meters.valueSpan.start);
  }
  const fps = metaOf(layer.metadata, 'timeCodesPerSecond');
  if (fps && !(typeof fps.value === 'number' && fps.value > 0)) {
    say('error', 'timeCodesPerSecond is a number above 0', fps.valueSpan.start);
  }
  const start = metaOf(layer.metadata, 'startTimeCode');
  const end = metaOf(layer.metadata, 'endTimeCode');
  if (start && end && typeof start.value === 'number' && typeof end.value === 'number' && end.value < start.value) {
    say('warning', 'endTimeCode is before startTimeCode', end.valueSpan.start);
  }
  const standing = metaOf(layer.metadata, 'defaultPrim');
  if (standing && !layer.prims.some(prim => prim.name === standing.value)) {
    say(
      'warning',
      `defaultPrim names "${asText(standing.value)}", and the layer has no such prim at its top`,
      standing.valueSpan.start,
    );
  }
  if (!standing && layer.prims.length > 1) {
    const first = layer.prims[0];
    if (first) {
      say('warning', 'The layer says no defaultPrim: a file that refers to it shows its first prim', 0);
    }
  }
  for (const prim of eachPrim(layer)) {
    primFindings(layer, prim, say);
  }
  return found;
}

type Say = (severity: 'error' | 'warning', message: string, at: number, prim?: string) => void;

function primFindings(layer: UsdLayer, prim: UsdPrim, say: Say): void {
  const known = PRIM_TYPES[prim.type];
  if (prim.type && !known) {
    say(
      'warning',
      `"${prim.type}" is no type of prim this tool knows: it is kept, and not drawn`,
      prim.span.start,
      prim.path,
    );
  }
  const kind = metaOf(prim.metadata, 'kind');
  if (kind && !(KINDS as readonly unknown[]).includes(kind.value)) {
    say(
      'warning',
      `kind is one of ${KINDS.join(', ')}, not ${JSON.stringify(kind.value)}`,
      kind.valueSpan.start,
      prim.path,
    );
  }
  const applied = textsOf(metaOf(prim.metadata, 'apiSchemas')?.value);
  const attributes: Record<string, Attribute> = { ...(known?.attributes ?? (prim.type ? {} : IMAGEABLE)) };
  for (const schema of applied) {
    /* an instance of a schema is written as CollectionAPI:name */
    Object.assign(attributes, API_SCHEMAS[schema.split(':')[0] ?? ''] ?? {});
  }
  const seen = new Set<string>();
  for (const property of prim.properties) {
    const key = `${property.name}|${property.written}`;
    if (seen.has(key)) {
      say('error', `The property ${property.name} is written twice`, property.span.start, prim.path);
    }
    seen.add(key);
    propertyFindings(layer, prim, property, attributes[property.name], say);
  }
  /* how it is placed */
  const order = propertyOf(prim, 'xformOpOrder');
  const { missing } = transformOf(prim);
  for (const name of missing) {
    say(
      'error',
      prim.properties.some(one => one.name === name)
        ? `xformOpOrder names ${name}, whose value cannot be read as what it does`
        : `xformOpOrder names ${name}, and the prim has no such property`,
      order?.span.start ?? prim.span.start,
      prim.path,
    );
  }
  const ordered = new Set(textsOf(order?.value).map(name => name.replace(/^!invert!/, '')));
  for (const property of prim.properties) {
    if (property.name.startsWith('xformOp:') && !ordered.has(property.name)) {
      say('warning', `${property.name} does nothing: xformOpOrder does not name it`, property.span.start, prim.path);
    }
  }
  if (prim.type === 'Mesh') {
    meshFindings(prim, say);
  }
}

const typeSaid = (property: UsdProperty): string => `${property.type}${property.array ? '[]' : ''}`;

function propertyFindings(
  layer: UsdLayer,
  prim: UsdPrim,
  property: UsdProperty,
  known: Attribute | undefined,
  say: Say,
): void {
  const at = property.valueSpan?.start ?? property.span.start;
  if (known && property.type !== 'rel' && !known.types.includes(typeSaid(property))) {
    say(
      'warning',
      `${property.name} is written as ${typeSaid(property)}, and OpenUSD has it as ${known.types.join(' or ')}`,
      property.span.start,
      prim.path,
    );
  }
  if (known?.among && typeof property.value === 'string' && !known.among.includes(property.value)) {
    say('error', `${property.name} is one of ${known.among.join(', ')}, not "${property.value}"`, at, prim.path);
  }
  /* what it leads to is a prim of the layer, unless a file it refers to may bring it */
  for (const target of property.targets ?? []) {
    const path = target.split('.')[0] ?? '';
    if (path.startsWith('/') && !layer.byPath.has(path) && !mayComeFromElsewhere(layer, path)) {
      say('warning', `${property.name} leads to <${target}>, and the layer has no such prim`, at, prim.path);
    } else if (property.name === 'material:binding') {
      const bound = layer.byPath.get(path);
      if (bound && bound.type !== 'Material') {
        say('error', `material:binding leads to <${target}>, which is no Material`, at, prim.path);
      }
    }
  }
  if (property.samples) {
    const widths = new Set(property.samples.map(sample => numbersOf(sample.value)?.length ?? -1));
    if (widths.size > 1) {
      say('error', `The time samples of ${property.name} are not all of one shape`, at, prim.path);
    }
    if (!property.samples.length) {
      say('warning', `${property.name} has no time samples`, at, prim.path);
    }
  }
}
/* whether a prim that is not written in the layer may be brought by a file a prim above it refers to, or by a variant */
function mayComeFromElsewhere(layer: UsdLayer, path: string): boolean {
  const parts = path.split('/').filter(Boolean);
  for (let depth = parts.length; depth > 0; depth--) {
    const above = layer.byPath.get(`/${parts.slice(0, depth).join('/')}`);
    if (above) {
      return (
        above.variantSets.length > 0 ||
        ['references', 'payload', 'inherits', 'specializes'].some(name => metaOf(above.metadata, name))
      );
    }
  }
  return false;
}

function meshFindings(prim: UsdPrim, say: Say): void {
  const points = propertyOf(prim, 'points');
  const counts = propertyOf(prim, 'faceVertexCounts');
  const indices = propertyOf(prim, 'faceVertexIndices');
  if (!points || !counts || !indices) {
    /* a mesh that takes its shape from a file it refers to says none of them */
    if (points || counts || indices) {
      say(
        'error',
        'A mesh says its points, faceVertexCounts and faceVertexIndices together',
        prim.span.start,
        prim.path,
      );
    }
    return;
  }
  const pointCount = isNumbers(points.value) ? points.value.numbers.length / Math.max(1, points.value.width) : 0;
  if (isNumbers(points.value) && points.value.width !== 3) {
    say('error', 'Each point of a mesh is three numbers', points.span.start, prim.path);
  }
  const each = numbersOf(counts.value) ?? [];
  const index = numbersOf(indices.value) ?? [];
  const sum = each.reduce((total, one) => total + one, 0);
  if (sum !== index.length) {
    say(
      'error',
      `The faces of the mesh take ${sum} corners in all, and faceVertexIndices has ${index.length}`,
      indices.span.start,
      prim.path,
    );
  }
  if (each.some(one => one < 3 || !Number.isInteger(one))) {
    say('error', 'A face of a mesh has three corners at least', counts.span.start, prim.path);
  }
  const beyond = index.find(one => one < 0 || one >= pointCount || !Number.isInteger(one));
  if (beyond !== undefined && pointCount) {
    say(
      'error',
      `faceVertexIndices names point ${beyond}, and the mesh has ${pointCount} points`,
      indices.span.start,
      prim.path,
    );
  }
}

/* the files a layer names, each with where it names it */
export interface NamedFile {
  readonly asset: string;
  readonly prim?: string;
  readonly at: number;
  readonly from?: string;
  readonly as: 'sublayer' | 'reference' | 'payload' | 'texture';
}
/** The files a layer names, each with where it is named and as what. */
export function filesNamed(layer: UsdLayer): NamedFile[] {
  const files: NamedFile[] = [];
  const of = (meta: UsdMeta | undefined, as: NamedFile['as'], from?: string): void => {
    for (const { asset, prim } of assetsOf(meta?.value)) {
      if (asset) {
        files.push({ asset, ...(prim ? { prim } : {}), at: meta?.valueSpan.start ?? 0, ...(from ? { from } : {}), as });
      }
    }
  };
  of(metaOf(layer.metadata, 'subLayers'), 'sublayer');
  for (const prim of eachPrim(layer)) {
    of(metaOf(prim.metadata, 'references'), 'reference', prim.path);
    of(metaOf(prim.metadata, 'payload'), 'payload', prim.path);
    for (const property of prim.properties) {
      if (property.type === 'asset') {
        for (const { asset } of assetsOf(property.value)) {
          if (asset) {
            files.push({ asset, at: property.valueSpan?.start ?? property.span.start, from: prim.path, as: 'texture' });
          }
        }
      }
    }
  }
  return files;
}

/** Everything that is wrong in the text of a layer, with the files it names looked for where something can look. */
export async function usdFindings(text: string, beside?: Beside): Promise<UsdFinding[]> {
  const layer = readUsd(text);
  const found = layerFindings(layer);
  if (!beside) {
    return found;
  }
  const lines = lineFinder(text);
  for (const file of filesNamed(layer)) {
    if (found.length >= MOST) {
      break;
    }
    const say = (severity: 'error' | 'warning', message: string): void => {
      found.push({ severity, message, ...lines(file.at), ...(file.from ? { prim: file.from } : {}) });
    };
    if (leavesProject(file.asset)) {
      say('warning', `"${file.asset}" is outside the project, and is not shown here`);
      continue;
    }
    const path = relative(file.asset);
    const ending = endingOf(path);
    if (!(await beside.has(path))) {
      say('error', `The file "${file.asset}" is not there`);
      continue;
    }
    if (file.as === 'texture') {
      continue;
    }
    if ((BINARY_ENDINGS as readonly string[]).includes(ending)) {
      say('warning', `"${file.asset}" is a binary USD file, which is not shown inside another scene here`);
    } else if (!(READ_ENDINGS as readonly string[]).includes(ending)) {
      say('warning', `"${file.asset}" is no USD or glTF file, and is not shown here`);
    } else if (file.as === 'sublayer' && ending !== '.usda') {
      say('error', `A sublayer is a USD layer, and "${file.asset}" is none`);
    } else if (file.prim && ending === '.usda') {
      const other = await beside.text(path);
      if (other !== undefined && !readUsd(other).byPath.has(file.prim)) {
        say('error', `"${file.asset}" has no prim <${file.prim}>`);
      }
    }
  }
  return found;
}

/* the line and column of a place in a text */
export function lineFinder(text: string): (offset: number) => { line: number; column: number } {
  const starts = [0];
  for (let index = text.indexOf('\n'); index >= 0; index = text.indexOf('\n', index + 1)) {
    starts.push(index + 1);
  }
  return offset => {
    let low = 0;
    let high = starts.length - 1;
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if ((starts[middle] ?? 0) <= offset) {
        low = middle;
      } else {
        high = middle - 1;
      }
    }
    return { line: low + 1, column: offset - (starts[low] ?? 0) + 1 };
  };
}

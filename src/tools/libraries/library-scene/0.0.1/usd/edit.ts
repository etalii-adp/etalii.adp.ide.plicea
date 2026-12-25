/* What changes a USD layer: each change is a splice of its text, so every line a change is not about stays as the
   program that wrote the file left it, with its comments and its order. A change answers the text afterwards; one that
   cannot be made throws an Error whose sentence says why, and changes nothing. A prim written inside a variant is
   changed as text alone. Nothing here knows a page. */
import {
  eachPrim,
  isPrimName,
  metaOf,
  nameOfPath,
  numbersOf,
  parentPath,
  propertyOf,
  readUsd,
  type Span,
  type UsdLayer,
  type UsdMeta,
  type UsdPrim,
  type UsdProperty,
  type UsdSample,
  type UsdValue,
} from './read';
import { animated, AT_REST, SIMPLE_ORDER, timingOf, transformOf, valueAt, type Simple, type Vec3 } from './xform';

export interface Edited {
  readonly text: string;
  /* the prims the change made or is about, by their paths as they are afterwards */
  readonly paths: readonly string[];
}
const INDENT = '    ';

/* ---- writing values ---- */

/** A number as a layer writes it: no more decimals than it needs, six at most. */
export function numberSaid(value: number): string {
  if (!Number.isFinite(value)) {
    return value > 0 ? 'inf' : value < 0 ? '-inf' : 'nan';
  }
  const rounded = Math.round(value * 1e6) / 1e6;
  return Object.is(rounded, -0) ? '0' : String(rounded);
}
export const tupleSaid = (values: readonly number[]): string => `(${values.map(numberSaid).join(', ')})`;
export const textSaid = (text: string): string =>
  `"${text.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n')}"`;
/** The name of a file as a layer writes it; refused where it holds what would end it. */
export function assetSaid(asset: string, prim?: string): string {
  if (/[@\n\r]/.test(asset)) {
    throw new Error('The name of a file holds no @ and no end of a line.');
  }
  if (prim !== undefined && !/^\/[A-Za-z0-9_/]*$/.test(prim)) {
    throw new Error(`"${prim}" is no path of a prim.`);
  }
  return `@${asset}@${prim ? `<${prim}>` : ''}`;
}

/* ---- the text around a place ---- */

const lineStart = (text: string, at: number): number => text.lastIndexOf('\n', at - 1) + 1;
const lineEnd = (text: string, at: number): number => {
  const end = text.indexOf('\n', at);
  return end < 0 ? text.length : end;
};
/* what a line is indented with, where only blanks stand before a place on it */
function indentAt(text: string, at: number): string {
  const before = text.slice(lineStart(text, at), at);
  return /^[ \t]*$/.test(before) ? before : (/^[ \t]*/.exec(before)?.[0] ?? '');
}
const newline = (text: string): string => (text.includes('\r\n') ? '\r\n' : '\n');
const splice = (text: string, span: Span, put: string): string =>
  text.slice(0, span.start) + put + text.slice(span.end);
/* a statement with the whole of its line where it has the line to itself, so that taking it away leaves no empty line */
function wholeLines(text: string, span: Span): Span {
  const start = lineStart(text, span.start);
  const end = lineEnd(text, span.end);
  const alone = /^[ \t]*$/.test(text.slice(start, span.start)) && /^[ \t;]*\r?$/.test(text.slice(span.end, end));
  return alone ? { start, end: Math.min(text.length, end + 1) } : span;
}

function primAt(layer: UsdLayer, path: string): UsdPrim {
  const prim = layer.byPath.get(path);
  if (!prim) {
    throw new Error(`The scene has no prim "${path}".`);
  }
  if (prim.inVariant) {
    throw new Error(`"${path}" is written inside a variant: change it in the text of the file.`);
  }
  return prim;
}
function readable(text: string): UsdLayer {
  const layer = readUsd(text);
  const error = layer.findings.find(one => one.severity === 'error');
  if (error) {
    throw new Error(`The file cannot be changed while it has a mistake: ${error.message} (line ${error.line}).`);
  }
  return layer;
}
/* a name no prim under a parent has, made of the one asked for */
export function freeName(layer: UsdLayer, parent: string, wanted: string): string {
  const base = wanted.replace(/[^A-Za-z0-9_]/g, '_').replace(/^(?=\d)/, '_') || 'Prim';
  const taken = new Set((parent ? (layer.byPath.get(parent)?.children ?? []) : layer.prims).map(one => one.name));
  if (!taken.has(base)) {
    return base;
  }
  const stem = base.replace(/(?<![_\d])_?\d+$/, '');
  for (let count = 2; ; count++) {
    if (!taken.has(`${stem}_${count}`)) {
      return `${stem}_${count}`;
    }
  }
}

/* ---- prims ---- */

export interface NewPrim {
  readonly type: string;
  readonly name: string;
  /* the lines of its metadata, as `kind = "component"`, and of its properties, as `double radius = 0.5` */
  readonly metadata?: readonly string[];
  readonly properties?: readonly string[];
}
function primText({ type, name, metadata = [], properties = [] }: NewPrim, indent: string, nl: string): string {
  const head = `${indent}def ${type ? `${type} ` : ''}"${name}"`;
  const meta = metadata.length
    ? ` (${nl}${metadata.map(line => `${indent}${INDENT}${line}`).join(nl)}${nl}${indent})`
    : '';
  const body = properties.map(line => `${indent}${INDENT}${line}${nl}`).join('');
  return `${head}${meta}${nl}${indent}{${nl}${body}${indent}}${nl}`;
}
/* the place a new child of a prim is written at, before its closing brace, and what it is indented with */
function childPlace(text: string, parent: UsdPrim): { at: number; indent: string; before: string } {
  const nl = newline(text);
  const indent = indentAt(text, parent.span.start) + INDENT;
  const closing = parent.body.end;
  const start = lineStart(text, closing);
  if (/^[ \t]*$/.test(text.slice(start, closing))) {
    return { at: start, indent, before: '' };
  }
  /* { } on one line: the brace gets a line of its own */
  return { at: closing, indent, before: nl };
}

/** Adds a prim under a parent, or at the top of the layer where the parent is ''. Its name is made free. */
export function addPrim(text: string, parent: string, prim: NewPrim): Edited {
  const layer = readable(text);
  if (prim.type && !/^[A-Za-z_][A-Za-z0-9_]*$/.test(prim.type)) {
    throw new Error(`"${prim.type}" is no type of a prim.`);
  }
  const name = freeName(layer, parent, prim.name);
  const nl = newline(text);
  if (!parent) {
    const head = text.trim() ? text.trimEnd() + nl + nl : `#usda 1.0${nl}${nl}`;
    return { text: head + primText({ ...prim, name }, '', nl), paths: [`/${name}`] };
  }
  const into = primAt(layer, parent);
  const { at, indent, before } = childPlace(text, into);
  const closingIndent = indentAt(text, into.span.start);
  const blank = into.children.length || into.properties.length ? nl : '';
  const put = before
    ? `${nl}${primText({ ...prim, name }, indent, nl)}${closingIndent}`
    : `${blank}${primText({ ...prim, name }, indent, nl)}`;
  return { text: text.slice(0, at) + put + text.slice(at), paths: [`${parent}/${name}`] };
}

/* of some paths, those that are under none of the others */
export function topmost(paths: readonly string[]): string[] {
  const all = [...new Set(paths)];
  return all.filter(path => !all.some(other => other !== path && path.startsWith(`${other}/`)));
}

/** Takes prims away, with everything under them. */
export function removePrims(text: string, paths: readonly string[]): Edited {
  const layer = readable(text);
  const spans = topmost(paths)
    .map(path => primAt(layer, path))
    .map(prim => {
      const whole = wholeLines(text, prim.span);
      /* with the empty line before it, so that none is left double */
      const before = lineStart(text, whole.start - 1);
      return whole.start > 0 && /^[ \t]*\r?\n$/.test(text.slice(before, whole.start))
        ? { start: before, end: whole.end }
        : whole;
    })
    .sort((one, other) => other.start - one.start);
  let now = text;
  for (const span of spans) {
    now = splice(now, span, '');
  }
  return { text: now, paths: [] };
}

/* every place the text names a path, with what it names */
function pathsNamed(text: string): Array<{ span: Span; path: string }> {
  const found: Array<{ span: Span; path: string }> = [];
  for (const match of text.matchAll(/<(\/[^>\n]*)>/g)) {
    found.push({
      span: { start: match.index + 1, end: match.index + 1 + (match[1]?.length ?? 0) },
      path: match[1] ?? '',
    });
  }
  return found;
}
/* the text with every path at or under one prim written as at or under another */
function repathed(text: string, from: string, to: string): string {
  let now = text;
  for (const { span, path } of pathsNamed(text).reverse()) {
    if (path === from || path.startsWith(`${from}/`) || path.startsWith(`${from}.`)) {
      now = splice(now, span, to + path.slice(from.length));
    }
  }
  return now;
}

/** Gives a prim another name; what names it by its path in the layer follows, and so does defaultPrim. */
export function renamePrim(text: string, path: string, name: string): Edited {
  const layer = readable(text);
  const prim = primAt(layer, path);
  if (!isPrimName(name)) {
    throw new Error(`"${name}" is no name of a prim: letters, digits and _, not starting with a digit.`);
  }
  if (name === prim.name) {
    return { text, paths: [path] };
  }
  const parent = parentPath(path);
  if ((parent ? (layer.byPath.get(parent)?.children ?? []) : layer.prims).some(one => one.name === name)) {
    throw new Error(`A prim called "${name}" is there already.`);
  }
  const to = `${parent}/${name}`;
  /* the paths first: they are after the name or before it, and the name's place is found again afterwards */
  let now = repathed(text, path, to);
  const again = readUsd(now).byPath.get(path) ?? prim;
  now = splice(now, again.nameSpan, `"${name}"`);
  const standing = metaOf(layer.metadata, 'defaultPrim');
  if (!parent && standing?.value === prim.name) {
    now = setLayerMeta(now, 'defaultPrim', textSaid(name)).text;
  }
  return { text: now, paths: [to] };
}

/** A copy of a prim beside it, with everything under it, under a name of its own. */
export function duplicatePrim(text: string, path: string): Edited {
  const layer = readable(text);
  const prim = primAt(layer, path);
  const parent = parentPath(path);
  const name = freeName(layer, parent, prim.name);
  const nl = newline(text);
  const indent = indentAt(text, prim.span.start);
  const copy =
    text.slice(prim.span.start, prim.nameSpan.start) + `"${name}"` + text.slice(prim.nameSpan.end, prim.span.end);
  const to = `${parent}/${name}`;
  const at = prim.span.end;
  const put = `${nl}${nl}${indent}${repathed(copy, path, to)}`;
  return { text: text.slice(0, at) + put + text.slice(at), paths: [to] };
}

/** Puts a prim under another prim, or at the top of the layer where that is ''. */
export function movePrim(text: string, path: string, parent: string): Edited {
  const layer = readable(text);
  const prim = primAt(layer, path);
  if (parent === parentPath(path)) {
    return { text, paths: [path] };
  }
  if (parent === path || parent.startsWith(`${path}/`)) {
    throw new Error('A prim cannot be put under itself.');
  }
  if (parent) {
    primAt(layer, parent);
  }
  const name = freeName(layer, parent, prim.name);
  const to = `${parent}/${name}`;
  const nl = newline(text);
  const was = indentAt(text, prim.span.start);
  const lines = text.slice(prim.span.start, prim.span.end).split(/\r?\n/);
  const taken = removePrims(text, [path]).text;
  const after = readUsd(taken);
  const indent = parent ? indentAt(taken, primAt(after, parent).span.start) + INDENT : '';
  const body = lines
    .map((line, index) => (index === 0 ? indent + line : line.startsWith(was) ? indent + line.slice(was.length) : line))
    .join(nl);
  let now: string;
  if (!parent) {
    now = taken.trimEnd() + nl + nl + body + nl;
  } else {
    const into = primAt(after, parent);
    const { at, before } = childPlace(taken, into);
    const closing = indentAt(taken, into.span.start);
    const blank = into.children.length || into.properties.length ? nl : '';
    now = taken.slice(0, at) + (before ? `${nl}${body}${nl}${closing}` : `${blank}${body}${nl}`) + taken.slice(at);
  }
  /* its name where it had to take another, then every path that named it */
  if (name !== prim.name) {
    const moved = readUsd(now).byPath.get(`${parent}/${prim.name}`);
    if (moved) {
      now = splice(now, moved.nameSpan, `"${name}"`);
    }
  }
  return { text: repathed(now, path, to), paths: [to] };
}

/* ---- properties and metadata ---- */

export interface Written {
  /* double3, token, rel, … with [] where it is a list */
  readonly type: string;
  readonly name: string;
  readonly uniform?: boolean;
}
/** Sets a property of a prim to a value as the layer writes it, or takes the property away where the value is null. */
export function setProperty(
  text: string,
  path: string,
  { type, name, uniform }: Written,
  value: string | null,
): Edited {
  const layer = readable(text);
  const prim = primAt(layer, path);
  const has = propertyOf(prim, name);
  const done = { paths: [path] };
  if (has?.written === 'value' || (has && type === 'rel')) {
    if (value === null) {
      return { text: splice(text, wholeLines(text, has.span), ''), ...done };
    }
    return {
      text: has.valueSpan
        ? splice(text, has.valueSpan, value)
        : splice(text, { start: has.span.end, end: has.span.end }, ` = ${value}`),
      ...done,
    };
  }
  if (value === null) {
    return { text, ...done };
  }
  const nl = newline(text);
  const indent = indentAt(text, prim.span.start) + INDENT;
  const line = `${indent}${uniform ? 'uniform ' : ''}${type} ${name} = ${value}`;
  const last = prim.properties[prim.properties.length - 1];
  if (last) {
    const at = lineEnd(text, last.span.end);
    return { text: text.slice(0, at) + nl + line + text.slice(at), ...done };
  }
  /* the first thing of the prim: right after its opening brace */
  const at = prim.body.start;
  const rest = text.slice(at, lineEnd(text, at));
  const put = /^[ \t]*\r?$/.test(rest) ? `${nl}${line}` : `${nl}${line}${nl}${indentAt(text, prim.span.start)}`;
  return { text: text.slice(0, at) + put + text.slice(at).replace(/^[ \t]+(?=\})/, ''), ...done };
}

function metaSet(
  text: string,
  entries: readonly UsdMeta[],
  metaSpan: Span | undefined,
  after: number,
  indent: string,
  name: string,
  value: string | null,
  listOp?: string,
): string {
  const nl = newline(text);
  const has = metaOf(entries, name);
  if (has) {
    return value === null ? splice(text, wholeLines(text, has.span), '') : splice(text, has.valueSpan, value);
  }
  if (value === null) {
    return text;
  }
  const line = `${indent}${INDENT}${listOp ? `${listOp} ` : ''}${name} = ${value}`;
  if (metaSpan) {
    const close = metaSpan.end - 1;
    const start = lineStart(text, close);
    return /^[ \t]*$/.test(text.slice(start, close))
      ? text.slice(0, start) + line + nl + text.slice(start)
      : text.slice(0, close) + nl + line + nl + indent + text.slice(close);
  }
  return `${text.slice(0, after)} (${nl}${line}${nl}${indent})${text.slice(after)}`;
}
/** Sets a piece of metadata of a prim, as kind or references, or takes it away where the value is null. */
export function setPrimMeta(text: string, path: string, name: string, value: string | null, listOp?: string): Edited {
  const layer = readable(text);
  const prim = primAt(layer, path);
  const indent = indentAt(text, prim.span.start);
  return {
    text: metaSet(text, prim.metadata, prim.metaSpan, prim.nameSpan.end, indent, name, value, listOp),
    paths: [path],
  };
}
/** Sets a piece of metadata of the layer, as upAxis or defaultPrim, or takes it away where the value is null. */
export function setLayerMeta(text: string, name: string, value: string | null): Edited {
  const layer = readable(text);
  const nl = newline(text);
  if (!layer.metaSpan && value !== null) {
    const header = /^#usda[^\n]*/.exec(text);
    const at = header ? header[0].length : 0;
    const head = header ? '' : `#usda 1.0`;
    return {
      text: `${head}${text.slice(0, at)}${nl}(${nl}${INDENT}${name} = ${value}${nl})${header ? '' : nl}${text.slice(at)}`,
      paths: [],
    };
  }
  return { text: metaSet(text, layer.metadata, layer.metaSpan, 0, '', name, value), paths: [] };
}

/* ---- the picture of a material ---- */

const idOf = (prim: UsdPrim | undefined): string => {
  const value = prim ? propertyOf(prim, 'info:id')?.value : undefined;
  return typeof value === 'string' ? value : '';
};
/* the shader of a material that says how its surface looks, and the picture its colour is read from where it has one */
function surfaceOf(layer: UsdLayer, material: UsdPrim): { surface?: UsdPrim; picture?: UsdPrim; connected: boolean } {
  const surface = material.children.find(one => one.type === 'Shader' && idOf(one) === 'UsdPreviewSurface');
  const colour = surface?.properties.find(one => one.name === 'inputs:diffuseColor' && one.written === 'connect');
  const from = colour?.targets?.[0];
  const picture = from ? layer.byPath.get(from.slice(0, from.lastIndexOf('.'))) : undefined;
  return {
    ...(surface ? { surface } : {}),
    ...(picture && idOf(picture) === 'UsdUVTexture' ? { picture } : {}),
    connected: !!colour,
  };
}
/** The file the colour of a material is read from, as the layer names it; '' where it is a colour alone. */
export function materialPicture(layer: UsdLayer, path: string): string {
  const material = layer.byPath.get(path);
  const picture = material ? surfaceOf(layer, material).picture : undefined;
  const value = picture ? propertyOf(picture, 'inputs:file')?.value : undefined;
  return value && typeof value === 'object' && 'asset' in value ? value.asset : '';
}
/** Has the colour of a material read from a picture file, by its path from the folder of the scene; null makes it a
    colour alone again. The picture is a shader of the material (UsdUVTexture) that reads the texture coordinates
    called st, as every program that reads USD expects it. */
export function setMaterialPicture(text: string, path: string, file: string | null): Edited {
  const layer = readable(text);
  const material = primAt(layer, path);
  if (material.type !== 'Material') {
    throw new Error(`"${path}" is no material.`);
  }
  const { surface, picture, connected } = surfaceOf(layer, material);
  if (!surface) {
    throw new Error(`"${material.name}" has no surface (a UsdPreviewSurface shader) a picture could colour.`);
  }
  const done = { paths: [path] };
  const colour = { type: 'color3f', name: 'inputs:diffuseColor' };
  if (picture && file !== null) {
    return {
      text: setProperty(text, picture.path, { type: 'asset', name: 'inputs:file' }, assetSaid(file)).text,
      ...done,
    };
  }
  if (connected && !picture) {
    throw new Error(
      `The colour of "${material.name}" is connected in a way of its own: change it in the text of the file.`,
    );
  }
  if (file === null) {
    if (!picture) {
      return { text, ...done };
    }
    const link = surface.properties.find(one => one.name === colour.name && one.written === 'connect');
    const unlinked = link ? splice(text, wholeLines(text, link.span), '') : text;
    const coloured = setProperty(unlinked, surface.path, colour, '(0.6, 0.6, 0.6)').text;
    const reader = picture.properties.find(one => one.name === 'inputs:st' && one.written === 'connect')?.targets?.[0];
    const readerPath = reader ? reader.slice(0, reader.lastIndexOf('.')) : '';
    const gone = [picture.path, ...(layer.byPath.get(readerPath)?.path.startsWith(`${path}/`) ? [readerPath] : [])];
    return { text: removePrims(coloured, gone).text, ...done };
  }
  const said = assetSaid(file);
  const reader = freeName(layer, path, 'Coordinates');
  const name = freeName(layer, path, 'Picture');
  let now = addPrim(text, path, {
    type: 'Shader',
    name: reader,
    properties: [
      'uniform token info:id = "UsdPrimvarReader_float2"',
      'string inputs:varname = "st"',
      'float2 outputs:result',
    ],
  }).text;
  now = addPrim(now, path, {
    type: 'Shader',
    name,
    properties: [
      'uniform token info:id = "UsdUVTexture"',
      `asset inputs:file = ${said}`,
      `float2 inputs:st.connect = <${path}/${reader}.outputs:result>`,
      'token inputs:wrapS = "repeat"',
      'token inputs:wrapT = "repeat"',
      'float3 outputs:rgb',
    ],
  }).text;
  now = setProperty(now, surface.path, colour, null).text;
  now = setProperty(
    now,
    surface.path,
    { ...colour, name: `${colour.name}.connect` },
    `<${path}/${name}.outputs:rgb>`,
  ).text;
  return { text: now, ...done };
}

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

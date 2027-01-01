/* Edits of a property of a prim, and of the material it looks like. */
import {
  type Edited,
  INDENT,
  addPrim,
  assetSaid,
  childPlace,
  freeName,
  indentAt,
  lineEnd,
  metaSet,
  newline,
  primAt,
  readable,
  removePrims,
  repathed,
  splice,
  wholeLines,
} from './prims';
import { parentPath, readUsd } from './read-usd';
import { type UsdLayer, type UsdPrim, isPropertyName, propertyOf } from './read';
import { isValueType } from './schema';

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
  if (!isPropertyName(name)) {
    throw new Error(
      `"${name}" is no name of a property: letters, digits and _, not starting with a digit, with : between its parts.`,
    );
  }
  if (!isValueType(type)) {
    throw new Error(
      `"${type}" is no type USD knows: double, float, int, token, string, asset, color3f, point3f[], rel…`,
    );
  }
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

/* ---- the picture of a material ---- */

const idOf = (prim: UsdPrim | undefined): string => {
  const value = prim ? propertyOf(prim, 'info:id')?.value : undefined;
  return typeof value === 'string' ? value : '';
};
/* the shader of a material that says how its surface looks, and the picture its color is read from where it has one */
function surfaceOf(layer: UsdLayer, material: UsdPrim): { surface?: UsdPrim; picture?: UsdPrim; connected: boolean } {
  const surface = material.children.find(one => one.type === 'Shader' && idOf(one) === 'UsdPreviewSurface');
  const color = surface?.properties.find(one => one.name === 'inputs:diffuseColor' && one.written === 'connect');
  const from = color?.targets?.[0];
  const picture = from ? layer.byPath.get(from.slice(0, from.lastIndexOf('.'))) : undefined;
  return {
    ...(surface ? { surface } : {}),
    ...(picture && idOf(picture) === 'UsdUVTexture' ? { picture } : {}),
    connected: !!color,
  };
}
/** The file the color of a material is read from, as the layer names it; '' where it is a color alone. */
export function materialPicture(layer: UsdLayer, path: string): string {
  const material = layer.byPath.get(path);
  const picture = material ? surfaceOf(layer, material).picture : undefined;
  const value = picture ? propertyOf(picture, 'inputs:file')?.value : undefined;
  return value && typeof value === 'object' && 'asset' in value ? value.asset : '';
}
/** Has the color of a material read from a picture file, by its path from the folder of the scene; null makes it a
    color alone again. The picture is a shader of the material (UsdUVTexture) that reads the texture coordinates
    called st, as every program that reads USD expects it. */
export function setMaterialPicture(text: string, path: string, file: string | null): Edited {
  const layer = readable(text);
  const material = primAt(layer, path);
  if (material.type !== 'Material') {
    throw new Error(`"${path}" is no material.`);
  }
  const { surface, picture, connected } = surfaceOf(layer, material);
  if (!surface) {
    throw new Error(`"${material.name}" has no surface (a UsdPreviewSurface shader) a picture could color.`);
  }
  const done = { paths: [path] };
  const color = { type: 'color3f', name: 'inputs:diffuseColor' };
  if (picture && file !== null) {
    return {
      text: setProperty(text, picture.path, { type: 'asset', name: 'inputs:file' }, assetSaid(file)).text,
      ...done,
    };
  }
  if (connected && !picture) {
    throw new Error(
      `The color of "${material.name}" is connected in a way of its own: change it in the text of the file.`,
    );
  }
  if (file === null) {
    if (!picture) {
      return { text, ...done };
    }
    const link = surface.properties.find(one => one.name === color.name && one.written === 'connect');
    const unlinked = link ? splice(text, wholeLines(text, link.span), '') : text;
    const colored = setProperty(unlinked, surface.path, color, '(0.6, 0.6, 0.6)').text;
    const reader = picture.properties.find(one => one.name === 'inputs:st' && one.written === 'connect')?.targets?.[0];
    const readerPath = reader ? reader.slice(0, reader.lastIndexOf('.')) : '';
    const gone = [picture.path, ...(layer.byPath.get(readerPath)?.path.startsWith(`${path}/`) ? [readerPath] : [])];
    return { text: removePrims(colored, gone).text, ...done };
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
  now = setProperty(now, surface.path, color, null).text;
  now = setProperty(
    now,
    surface.path,
    { ...color, name: `${color.name}.connect` },
    `<${path}/${name}.outputs:rgb>`,
  ).text;
  return { text: now, ...done };
}

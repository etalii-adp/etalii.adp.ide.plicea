/* What is wrong in a glTF asset, held to the glTF 2.0 specification of Khronos as far as its JSON says: what it must
   have, the shape and the bounds of what it has, every index that names something that is not there, a tree of nodes
   that is none, accessors that reach past their buffers, and the files it names beside it. Each finding says where it
   is by its place in the JSON (/nodes/3/mesh), and, of a .gltf file, by the line that place is written on. What only
   the bytes of a buffer say, as whether its indices are in range, is not read here. Nothing here knows a page. */
import { type GltfJson, type Json, glbParts, isObject } from './read';
import { type GltfBeside, type GltfFinding, type Unplaced, list, placesOf } from './places-of';
import { assetFindings } from './asset-findings';

/* the files an asset names beside it: its buffers and the pictures of its images */
export function filesOf(json: GltfJson): Array<{ uri: string; pointer: string; key?: string }> {
  const files: Array<{ uri: string; pointer: string; key?: string }> = [];
  list(json.buffers).forEach((buffer, at) => {
    if (isObject(buffer) && typeof buffer.uri === 'string' && !buffer.uri.startsWith('data:')) {
      files.push({ uri: buffer.uri, pointer: `/buffers/${at}/uri` });
    }
  });
  list(json.images).forEach((image, at) => {
    if (isObject(image) && typeof image.uri === 'string' && !image.uri.startsWith('data:')) {
      files.push({ uri: image.uri, pointer: `/images/${at}/uri`, key: `images/${at}` });
    }
  });
  return files;
}
/** The path of a file an asset names, from the folder the asset is in; nothing where it leads elsewhere. */
export function besidePath(uri: string): string | undefined {
  if (/^[a-z][a-z0-9+.-]*:|^\/|^\\/i.test(uri)) {
    return undefined;
  }
  try {
    return decodeURIComponent(uri)
      .replace(/\\/g, '/')
      .replace(/^(\.\/)+/, '');
  } catch {
    return uri;
  }
}

const withLines = (text: string, found: ReadonlyArray<Omit<GltfFinding, 'line' | 'column'>>): GltfFinding[] => {
  const places = placesOf(text);
  if (!places) {
    return [...found];
  }
  const starts = [0];
  for (let index = text.indexOf('\n'); index >= 0; index = text.indexOf('\n', index + 1)) {
    starts.push(index + 1);
  }
  const lineOf = (offset: number): { line: number; column: number } => {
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
  return found.map(finding => {
    /* the place itself, else the nearest thing above it that is written */
    for (let pointer = finding.pointer; ; pointer = pointer.slice(0, pointer.lastIndexOf('/'))) {
      const at = places.get(pointer);
      if (at !== undefined) {
        return { ...finding, ...lineOf(at) };
      }
      if (!pointer) {
        return finding;
      }
    }
  });
};

async function fileFindings(json: GltfJson, beside: GltfBeside | undefined): Promise<Unplaced[]> {
  const found: Unplaced[] = [];
  for (const { uri, pointer, key } of filesOf(json)) {
    const path = besidePath(uri);
    if (path === undefined) {
      found.push({
        severity: 'warning',
        message: `"${uri}" is outside the project, and is not read here`,
        pointer,
        ...(key ? { key } : {}),
      });
    } else if (path.split('/').includes('..')) {
      found.push({
        severity: 'warning',
        message: `"${uri}" is above the folder of the model, which a glTF file should not reach`,
        pointer,
        ...(key ? { key } : {}),
      });
    } else if (beside && !(await beside.has(path))) {
      found.push({ severity: 'error', message: `The file "${uri}" is not there`, pointer, ...(key ? { key } : {}) });
    }
  }
  return found;
}
/* what a browser or Node says of a text that is no JSON, without where in the text, which is said beside it */
function plainly(said: string): string {
  const at = said.search(/ in JSON at position | \(line \d/);
  return at < 0 ? said : said.slice(0, at);
}

/** Everything that is wrong in a .gltf file, by its text. */
export async function gltfFindings(text: string, beside?: GltfBeside): Promise<GltfFinding[]> {
  if (!text.trim()) {
    return [];
  }
  let json: GltfJson;
  try {
    const read = JSON.parse(text) as Json;
    if (!isObject(read)) {
      return [{ severity: 'error', message: 'A glTF file is a JSON object', pointer: '', line: 1, column: 1 }];
    }
    json = read as GltfJson;
  } catch (error) {
    const said = error instanceof Error ? error.message : String(error);
    const line = /line (\d+) column (\d+)/.exec(said);
    const position = /position (\d+)/.exec(said);
    const before = position ? text.slice(0, Number(position[1])) : '';
    return [
      {
        severity: 'error',
        message: `The file is no JSON: ${plainly(said)}`,
        pointer: '',
        line: line ? Number(line[1]) : before.split('\n').length,
        column: line ? Number(line[2]) : before.length - before.lastIndexOf('\n'),
      },
    ];
  }
  return withLines(text, [...assetFindings(json, false), ...(await fileFindings(json, beside))]);
}
/** Everything that is wrong in a .glb file, by its bytes. */
export async function glbFindings(bytes: Uint8Array, beside?: GltfBeside): Promise<GltfFinding[]> {
  if (!bytes.length) {
    return [];
  }
  try {
    const { json: text, bin } = glbParts(bytes);
    const json = JSON.parse(text) as GltfJson;
    if (!isObject(json)) {
      return [{ severity: 'error', message: 'The JSON of a GLB file is an object', pointer: '' }];
    }
    return [...assetFindings(json, true, bin?.length ?? 0), ...(await fileFindings(json, beside))];
  } catch (error) {
    return [{ severity: 'error', message: error instanceof Error ? error.message : String(error), pointer: '' }];
  }
}

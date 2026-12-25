/* How the documents of the scene tools are shared by a collaboration (spec 102). A USD scene and a .gltf model are
   texts, shared as every text document is, so that what one person changes reaches the others as the splice of the file
   it is; the files they name (models, pictures, buffers) are files a guest's page may ask the bytes of, and no other.
   A .glb model is one object, whole, so that of two who change it at once the last one is kept. A message of a
   collaboration holds so much, and a model is often larger: of such a file the guests are sent the JSON alone, which
   they read and change the outline and the Properties of without seeing its shapes, and the host puts its own binary
   buffer back beside what they changed. Nothing here reads a disk, draws, or knows a network. */
import { base64Of, bytesOf, isBase64 } from '../../../../../core/platform/base64';
import type { Lines, Shared, SharedForm, Sharing, Welcomed } from '../../../../ide/ide-collaboration/0.0.1/public';
import { besidePath, filesOf } from '../gltf/findings';
import { glbOf, glbParts, gltfOf, isGlb, isObject, type GltfJson } from '../gltf/read';
import { filesNamed, leavesProject, relative } from '../usd/findings';
import { readUsd } from '../usd/read';

/* the most of a .glb file a message of a collaboration carries, in characters of base64 */
export const MOST_SHARED = 900_000;
/* the most files of a document a guest may ask for */
const MOST_FILES = 200;

/** The files a USD layer names that are in the project, by their paths from its folder. */
export function usdFiles(text: string): string[] {
  try {
    return [
      ...new Set(
        filesNamed(readUsd(text))
          .filter(one => !leavesProject(one.asset))
          .map(one => relative(one.asset)),
      ),
    ]
      .filter(path => !path.split('/').includes('..'))
      .slice(0, MOST_FILES);
  } catch {
    return [];
  }
}
/** The files a glTF asset names that are beside it, by their paths from its folder. */
export function gltfFiles(json: GltfJson): string[] {
  return [...new Set(filesOf(json).map(one => besidePath(one.uri)))]
    .filter((path): path is string => path !== undefined && !path.split('/').includes('..'))
    .slice(0, MOST_FILES);
}

export const usdSharing =
  (kind: string, fileKind: string): Sharing =>
  kit => ({
    ...kit.textForm(kind, fileKind, 'USD scene'),
    bytes: doc => (typeof doc === 'string' ? usdFiles(doc) : []),
  });
export const gltfSharing =
  (kind: string, fileKind: string): Sharing =>
  kit => ({
    ...kit.textForm(kind, fileKind, 'glTF model'),
    bytes: doc => {
      try {
        return typeof doc === 'string' ? gltfFiles(gltfOf(doc)) : [];
      } catch {
        return [];
      }
    },
  });

/* ---- a .glb file ---- */

interface ModelObject {
  readonly id: 'm';
  /* the .glb file in base64 */
  readonly model: string;
}
const ID = 'm';
const sharedAs = (model: string): Shared => ({ objects: [{ id: ID, model } as ModelObject] });
const modelIn = (shared: Shared): string =>
  (shared.objects.find(object => object.id === ID) as ModelObject | undefined)?.model ?? '';
/* what a participant may put in the place of the model: a .glb file, or nothing yet */
const isModel = (text: string): boolean =>
  text === '' || (text.length <= MOST_SHARED && isBase64(text) && isGlb(bytesOf(text)));
const linesOf = (is: (text: string) => boolean): Lines => ({
  lineOf: object => JSON.stringify({ id: ID, model: (object as ModelObject).model }),
  objectOf: line => {
    try {
      const { id, model, ...more } = JSON.parse(line) as Partial<ModelObject>;
      return id === ID && typeof model === 'string' && !Object.keys(more).length && is(model)
        ? ({ id, model } as ModelObject)
        : undefined;
    } catch {
      return undefined;
    }
  },
});

/* what the JSON of a file sent without its binary buffer says of that buffer, in its extras: a mark of the buffer the
   host holds */
const MARK = 'pliceaSharedWithout';
/* the binary buffers this page holds back, by their marks: kept while the page is open, since Undo may lead back to any */
const held = new Map<string, Uint8Array>();
function markOf(bin: Uint8Array): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < bin.length; index += Math.max(1, Math.floor(bin.length / 65536))) {
    hash = Math.imul(hash ^ (bin[index] ?? 0), 0x01000193) >>> 0;
  }
  return `${bin.length.toString(16)}-${hash.toString(16)}`;
}
/** What is sent of a .glb file: the file where it is small enough, else its JSON alone, marked. */
export function sentGlb(text: string): string {
  if (text.length <= MOST_SHARED) {
    return text;
  }
  try {
    const parts = glbParts(bytesOf(text));
    const json = gltfOf(parts.json);
    if (!parts.bin) {
      return '';
    }
    const mark = markOf(parts.bin);
    held.set(mark, parts.bin);
    const extras = isObject(json.extras) ? json.extras : {};
    const sent = base64Of(glbOf(JSON.stringify({ ...json, extras: { ...extras, [MARK]: mark } })));
    return sent.length <= MOST_SHARED ? sent : '';
  } catch {
    return '';
  }
}
/** The .glb file of what was shared: where it was sent without its binary buffer, with the buffer this page holds. */
export function wholeGlb(text: string): string {
  if (!text) {
    return text;
  }
  try {
    const parts = glbParts(bytesOf(text));
    const json = gltfOf(parts.json);
    const mark = isObject(json.extras) ? json.extras[MARK] : undefined;
    const bin = typeof mark === 'string' ? held.get(mark) : undefined;
    if (parts.bin || !bin || !isObject(json.extras)) {
      return text;
    }
    const { [MARK]: _mark, ...extras } = json.extras;
    const { extras: _extras, ...rest } = json;
    return base64Of(glbOf(JSON.stringify(Object.keys(extras).length ? { ...rest, extras } : rest), bin));
  } catch {
    return text;
  }
}
/** Whether a .glb file was sent without its shapes, as a guest's page says. */
export function sharedWithout(json: GltfJson): boolean {
  return isObject(json.extras) && typeof json.extras[MARK] === 'string';
}

type Identity = Extract<Welcomed, { identity: unknown }>['identity'];
/* a file that is no text, shared as one object: what it is called, what may stand in its place, what is sent of it, the
   file again of what was sent, and the files of the project it names */
export interface BinaryShared {
  readonly kind: string;
  readonly fileKind: string;
  readonly called: string;
  readonly is: (text: string) => boolean;
  readonly sent: (text: string) => string;
  readonly whole: (text: string) => string;
  readonly bytes: (text: string) => string[];
  readonly unread: string;
}
/** How a file that is no text is shared by a collaboration: as one object, whole, so that of two who change it at once
    the last one is kept. */
export const binarySharing = ({
  kind,
  fileKind,
  called,
  is,
  sent,
  whole,
  bytes,
  unread: UNREAD,
}: BinaryShared): SharedForm => ({
  kind,
  fileKind,
  called,
  lines: linesOf(is),
  sharedOf: doc => sharedAs(sent(typeof doc === 'string' ? doc : '')),
  docOf: shared => whole(modelIn(shared)),
  bytes: doc => (typeof doc === 'string' && doc ? bytes(doc) : []),
  welcomeText: (identity, shared) =>
    JSON.stringify({ identity: { id: identity.id, name: identity.name, kind: identity.kind }, model: modelIn(shared) }),
  welcomed: text => {
    try {
      const read = JSON.parse(text) as { identity?: Partial<Identity>; model?: unknown };
      const { id, name, kind: said } = read.identity ?? {};
      if (
        typeof id !== 'string' ||
        typeof name !== 'string' ||
        typeof said !== 'string' ||
        typeof read.model !== 'string' ||
        !is(read.model)
      ) {
        return { error: UNREAD };
      }
      return { identity: { header: [], id, name, kind: said }, shared: sharedAs(read.model) };
    } catch {
      return { error: UNREAD };
    }
  },
  pageText: (_identity, shared) => modelIn(shared),
  pageDoc: text => (is(text) ? { doc: text } : { error: UNREAD }),
});

/** How a .glb model is shared: whole where it is small, and as its JSON alone where it is larger. */
export const glbSharing = (kind: string, fileKind: string): SharedForm =>
  binarySharing({
    kind,
    fileKind,
    called: 'GLB model',
    is: isModel,
    sent: sentGlb,
    whole: wholeGlb,
    bytes: doc => {
      try {
        return gltfFiles(gltfOf(glbParts(bytesOf(doc)).json));
      } catch {
        return [];
      }
    },
    unread: 'The model cannot be read.',
  });

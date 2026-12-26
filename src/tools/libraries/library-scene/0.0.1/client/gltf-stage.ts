/* A glTF model as objects the viewport draws, made by the loader of three.js from the JSON or the container of the
   model and the files it names beside it, which are read through the page. Every object that stands for a node of the
   model is marked with the node's key (nodes/3), so that a click in the viewport and a row of the outline name the same
   thing; the materials, the cameras and the animations of the model are found by their keys too. */
import { besidePath, filesOf } from '../gltf/findings';
import { glbParts, gltfOf, isGlb, keyOf, type GltfJson } from '../gltf/read';
import type { GLTF, Three, ThreeKit } from './three';

/* how the page reads a file beside the document, by its path from the folder the document is in */
export interface Files {
  readonly bytes: (path: string) => Promise<Uint8Array>;
}
export interface Model {
  readonly scene: Three.Group;
  readonly json: GltfJson;
  readonly gltf: GLTF;
  readonly cameras: ReadonlyMap<string, Three.Camera>;
  readonly materials: ReadonlyMap<string, Three.Material>;
  /* the animations by their keys, and what plays them */
  readonly clips: ReadonlyMap<string, Three.AnimationClip>;
  readonly mixer: Three.AnimationMixer;
  /* the files it names that could not be read */
  readonly missed: readonly string[];
}

const MEDIA: Readonly<Record<string, string>> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ktx2': 'image/ktx2',
  '.bin': 'application/octet-stream',
};
const folderOf = (path: string): string => (path.includes('/') ? path.slice(0, path.lastIndexOf('/') + 1) : '');
const ROOT = 'https://scene.invalid/';

/** The model of the bytes of a .gltf or .glb file. folder is where the file is, from the folder of the document, so that
    the files it names are found: '' for the document itself. */
export async function modelOf(kit: ThreeKit, bytes: Uint8Array, files: Files, folder = ''): Promise<Model> {
  const { THREE } = kit;
  const json = gltfOf(isGlb(bytes) ? glbParts(bytes).json : new TextDecoder().decode(bytes));
  /* the files it names are read first, and handed to the loader as addresses of what was read */
  const addresses = new Map<string, string>();
  const missed: string[] = [];
  await Promise.all(
    filesOf(json).map(async ({ uri }) => {
      const path = besidePath(uri);
      if (path === undefined || path.split('/').includes('..')) {
        missed.push(uri);
        return;
      }
      try {
        const read = await files.bytes(`${folder}${path}`);
        const ending = /\.[A-Za-z0-9]+$/.exec(path)?.[0].toLowerCase() ?? '';
        addresses.set(
          new URL(uri, ROOT).href,
          URL.createObjectURL(new Blob([read as BlobPart], { type: MEDIA[ending] ?? 'application/octet-stream' })),
        );
      } catch {
        missed.push(uri);
      }
    }),
  );
  const manager = new THREE.LoadingManager();
  /* nothing is asked of the network: a file that was not read leads nowhere */
  manager.setURLModifier(url =>
    url.startsWith('data:') || url.startsWith('blob:') ? url : (addresses.get(new URL(url, ROOT).href) ?? 'data:,'),
  );
  const loader = new kit.GLTFLoader(manager);
  try {
    const data = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    const gltf = await loader.parseAsync(data, ROOT);
    const cameras = new Map<string, Three.Camera>();
    const materials = new Map<string, Three.Material>();
    for (const [object, said] of gltf.parser.associations) {
      if ((object as Partial<Three.Object3D>).isObject3D && said.nodes !== undefined) {
        const one = object as Three.Object3D;
        /* a node that carries a mesh of several parts is a group of them: the group is the node */
        if (
          one.userData.key === undefined &&
          !(one.parent && gltf.parser.associations.get(one.parent)?.nodes === said.nodes)
        ) {
          one.userData.key = keyOf('nodes', said.nodes);
        }
        if ((one as Three.Camera).isCamera) {
          const camera = json.nodes?.[said.nodes]?.camera;
          if (camera !== undefined) {
            cameras.set(keyOf('cameras', camera), one as Three.Camera);
          }
        }
      } else if ((object as Three.Material).isMaterial && said.materials !== undefined) {
        materials.set(keyOf('materials', said.materials), object as Three.Material);
      }
    }
    const clips = new Map<string, Three.AnimationClip>();
    gltf.animations.forEach((clip, index) => {
      clips.set(keyOf('animations', index), clip);
    });
    const scene = gltf.scenes[json.scene ?? 0] ?? gltf.scene;
    return { scene, json, gltf, cameras, materials, clips, mixer: new THREE.AnimationMixer(scene), missed };
  } finally {
    for (const address of addresses.values()) {
      /* the loader has read them by now, or never will */
      setTimeout(() => {
        URL.revokeObjectURL(address);
      }, 30_000);
    }
  }
}

/** A model another file refers to, read from the project by its path from the folder of the document. */
export const loadGltf = async (kit: ThreeKit, path: string, files: Files): Promise<Model> =>
  modelOf(kit, await files.bytes(path), files, folderOf(path));

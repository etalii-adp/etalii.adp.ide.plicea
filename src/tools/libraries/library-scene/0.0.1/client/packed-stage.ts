/* A crate file or a package of USD as objects the viewport draws, made by the loader of USD files that three.js brings
   (MIT), which is loaded the first time one is shown. The loader names every object after its prim, so each is marked
   with the path of that prim (/Cabinet/Door), which is its key in the outline too. The pictures of a package are read
   from the package itself; nothing is asked of the project or the network. */
import type { Three, ThreeKit } from './three';

export interface PackedStage {
  readonly root: Three.Group;
  readonly clips: readonly Three.AnimationClip[];
  readonly mixer: Three.AnimationMixer;
  /* the materials by the paths of their prims, where the loader names them so */
  readonly materials: ReadonlyMap<string, Three.Material>;
}

/** The stage of the bytes of a .usdc, .usdz or .usd file. paths are the prims the outline lists; pictured is told
    whenever a picture of it has been read, so that it is drawn again. */
export async function packedStage(
  kit: ThreeKit,
  bytes: Uint8Array,
  paths: ReadonlySet<string>,
  pictured: () => void,
): Promise<PackedStage> {
  const { THREE } = kit;
  const { USDLoader } = await import('three/addons/loaders/USDLoader.js');
  const manager = new THREE.LoadingManager();
  /* a picture is read from an address the loader made of the bytes of the package, and nothing else is */
  manager.setURLModifier(url => (url.startsWith('blob:') || url.startsWith('data:') ? url : 'data:,'));
  manager.onLoad = pictured;
  manager.onProgress = pictured;
  const whole = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const root = new USDLoader(manager).parse(whole);
  const materials = new Map<string, Three.Material>();
  const mark = (object: Three.Object3D, parent: string): void => {
    for (const child of object.children) {
      const path = child.name ? `${parent}/${child.name}` : parent;
      if (child.name && paths.has(path)) {
        child.userData.key = path;
      }
      const material = (child as Three.Mesh).material as Three.Material | Three.Material[] | undefined;
      for (const one of Array.isArray(material) ? material : material ? [material] : []) {
        if (one.name) {
          materials.set(one.name, one);
        }
      }
      mark(child, path);
    }
  };
  mark(root, '');
  return { root, clips: root.animations, mixer: new THREE.AnimationMixer(root), materials };
}

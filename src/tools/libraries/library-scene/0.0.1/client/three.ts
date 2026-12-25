/* three.js (MIT), which draws a scene: the library itself, its loader of glTF files and the handles that move, turn and
   scale what is selected. All three are loaded the first time a scene or a model is shown, and not before. */
import type * as Three from 'three';
import type { GLTF, GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { TransformControls } from 'three/addons/controls/TransformControls.js';

export type { Three, GLTF };
export interface ThreeKit {
  readonly THREE: typeof Three;
  readonly GLTFLoader: typeof GLTFLoader;
  readonly TransformControls: typeof TransformControls;
}
let taking: Promise<ThreeKit> | undefined;
/** three.js with what this library uses of its add-ons, loaded once. */
export const threeKit = (): Promise<ThreeKit> =>
  (taking ??= Promise.all([
    import('three'),
    import('three/addons/loaders/GLTFLoader.js'),
    import('three/addons/controls/TransformControls.js'),
  ]).then(([THREE, loader, controls]) => ({
    THREE,
    GLTFLoader: loader.GLTFLoader,
    TransformControls: controls.TransformControls,
  })));

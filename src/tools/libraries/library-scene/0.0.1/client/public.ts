/* What the pages of the scene tools are made of: the page itself, and what it shows of each format. */
import { gltfAdapter } from './gltf-adapter';
import { sceneTool } from './opened.tsx';
import { usdAdapter } from './usd-adapter';

/** The page of a USD scene (.usda). */
export const usdView = sceneTool(usdAdapter);
/** The page of a glTF model: of a .gltf file, or of a .glb file where glb is true. */
export const gltfView = (glb: boolean) => sceneTool(gltfAdapter(glb));

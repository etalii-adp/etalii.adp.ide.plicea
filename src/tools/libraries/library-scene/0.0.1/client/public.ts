/* What the pages of the scene tools are made of: the page itself, and what it shows of each format; and, for a tool
   with a page of its own, the viewport alone with the three.js it draws with. */
import type { Tool } from '../../../../../core/client/common/tool/kit';
import { gltfAdapter } from './gltf-adapter/gltf-editing';
import { sceneTool } from './opened.tsx';
import { packedAdapter } from './packed-adapter';
import { storyAdapter } from './story-adapter';
import { usdAdapter } from './usd-adapter';

/** The page of a USD scene (.usda). */
export const usdView = sceneTool(usdAdapter);
/** The page of a glTF model: of a .gltf file, or of a .glb file where glb is true. */
export const gltfView = (glb: boolean): Tool => sceneTool(gltfAdapter(glb));
/** The page of a binary USD file (.usdc, .usdz), which is looked at. */
export const packedView = sceneTool(packedAdapter);
export { threeKit, type Three, type ThreeKit } from './three';
export type { HandleMode, Looked, PlacedObject, ViewportAsks } from './viewport';
export { Viewport } from './viewport/viewport-class';
/** The page of the story of a scene: its storyline, interactions and effects, on the scene it is about. */
export const storyView = sceneTool(storyAdapter);

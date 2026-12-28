/* What is wrong with a glTF model: what it refers to and is not there, and what is out of bounds. */
import type { GltfJson } from './read';
import type { Unplaced } from './places-of';
import { findInParts } from './asset-findings/asset-parts';
import { findInLooks } from './asset-findings/asset-looks';

/** What is wrong in the JSON of an asset. glb says that it is of a .glb file, whose first buffer names no file. */
export function assetFindings(json: GltfJson, glb: boolean, binLength?: number): Unplaced[] {
  const assetParts = findInParts(json);
  const { found } = assetParts;
  findInLooks(json, glb, binLength, assetParts);
  return found;
}

/* What a new map view starts with: no layers yet; the Toolbox adds one. */
import type { MapDocument } from '../document';

export const newExampleFile = (): MapDocument => ({ layers: [] });

/* what a new one starts with where the agent adds it: no layers either way */
export const newEmptyFile = newExampleFile;

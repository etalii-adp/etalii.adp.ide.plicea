/* What a new map view starts with: no layers yet; the Toolbox adds one. */
import type { MapDocument } from '../document';

export const starter = (): MapDocument => ({ layers: [] });

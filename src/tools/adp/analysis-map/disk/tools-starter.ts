/* What a new map view starts with: no layers yet; the Toolbox adds one. */
import type { MapDocument } from '../tools-document';

export const starter = (): MapDocument => ({ layers: [] });

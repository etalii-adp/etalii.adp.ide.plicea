/* What a new map view starts with: no layers yet; the Toolbox adds one. */
import type { MapDocument } from '../../../../../client/tools/adp/analysis-map/tools-document';

export const starter = (): MapDocument => ({ layers: [] });

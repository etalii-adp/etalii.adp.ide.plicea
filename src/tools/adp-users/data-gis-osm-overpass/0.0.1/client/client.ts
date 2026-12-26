/* What the tool says of itself to the pages (src/core/client/contract/statement.ts, ToolClient): gathered by tools.mjs.
   OSM Overpass shows nothing: the pages read only what it is called and its settings panel. */
import type { ToolClient } from '../../../../../core/client/contract/statement';
import { named } from '../tool';
import { settings } from './tool-settings';

export const tool = { named, settings } satisfies ToolClient;

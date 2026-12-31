/* What the tool says of itself to the pages (src/core/client/contract/statement.ts, ToolClient): gathered by tools.mjs. */
import type { ToolClient } from '../../../../../core/client/contract/statement';
import { view, shows, thumb } from './view';
import { runs } from './runs';
import { settings } from './tool-settings';

export const tool = { view, shows, thumb, runs, settings } satisfies ToolClient;

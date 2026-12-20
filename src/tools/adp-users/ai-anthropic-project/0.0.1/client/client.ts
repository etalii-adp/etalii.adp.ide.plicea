/* What the tool says of itself to the pages (src/core/platform/client/statement.ts, ToolClient): gathered by tools.mjs. */
import type { ToolClient } from '../../../../../core/platform/client/statement';
import { view, shows, thumb } from './view';
import { language } from './language';
import { properties } from './properties';
import { settings } from './tool-settings';

export const tool = { view, shows, thumb, language, properties, settings } satisfies ToolClient;

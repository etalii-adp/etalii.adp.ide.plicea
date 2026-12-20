/* What the tool says of itself to the pages (src/core/platform/client/statement.ts, ToolClient): gathered by tools.mjs. */
import type { ToolClient } from '../../../../../core/platform/client/statement';
import { view, shows, thumb } from './view';
import { properties } from './properties';
import { language } from './language';

export const tool = { view, shows, thumb, properties, language } satisfies ToolClient;

/* What the tool says of itself to the pages (src/tools/_client/statement.ts, ToolClient): gathered by tools.mjs. */
import type { ToolClient } from '../../../_client/statement';
import { view, shows, thumb } from './view';
import { properties } from './properties';
import { language } from './language';

export const tool = { view, shows, thumb, properties, language } satisfies ToolClient;

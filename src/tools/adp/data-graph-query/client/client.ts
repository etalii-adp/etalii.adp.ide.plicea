/* What the tool says of itself to the pages (src/tools/client/statement.ts, ToolClient): gathered by tools.mjs. */
import type { ToolClient } from '../../../client/statement';
import { view, shows, kept } from './view';
import { language } from './language';

export const tool = { view, shows, kept, language } satisfies ToolClient;

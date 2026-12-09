/* What the tool says of itself to the pages (src/core/tools/client/statement.ts, ToolClient): gathered by tools.mjs. */
import type { ToolClient } from '../../../client/statement';
import { view, shows, kept } from './tools-view';
import { language } from './tools-language';

export const tool = { view, shows, kept, language } satisfies ToolClient;

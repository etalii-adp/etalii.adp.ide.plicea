/* What the tool says of itself to the pages (src/core/client/contract/statement.ts, ToolClient): gathered by tools.mjs. */
import type { ToolClient } from '../../../../../core/client/contract/statement';
import { view, shows } from './view';
import { language } from './language';
import { properties } from './about';

export const tool = { view, shows, language, properties } satisfies ToolClient;

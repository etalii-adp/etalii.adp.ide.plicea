/* What the tool says of itself to the pages (src/core/client/contract/statement.ts, ToolClient): gathered by tools.mjs. */
import type { ToolClient } from '../../../../../core/client/contract/statement';
import { shows, kept } from './view';
import { view } from './view.tsx';
import { language } from './language';

export const tool = { view, shows, kept, language } satisfies ToolClient;

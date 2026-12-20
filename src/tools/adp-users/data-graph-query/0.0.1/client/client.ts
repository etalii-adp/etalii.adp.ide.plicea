/* What the tool says of itself to the pages (src/core/platform/client/statement.ts, ToolClient): gathered by tools.mjs. */
import type { ToolClient } from '../../../../../core/platform/client/statement';
import { shows, kept } from './view';
import { view } from './view.tsx';
import { language } from './language';

export const tool = { view, shows, kept, language } satisfies ToolClient;

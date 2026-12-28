/* What Rubics Cube solver says of itself to the pages (src/core/client/contract/statement.ts, ToolClient). */
import type { ToolClient } from '../../../../../core/client/contract/statement';
import { shows, view } from './view';

export const tool = { view, shows } satisfies ToolClient;

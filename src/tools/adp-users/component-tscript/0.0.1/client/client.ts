/* What the tool says of itself to the pages (src/core/client/contract/statement.ts, ToolClient): gathered by tools.mjs. */
import type { ToolClient } from '../../../../../core/client/contract/statement';
import { settings } from './tool-settings';
import { ComponentState } from './parts.tsx';
import { runs } from './runs';

export const tool = {
  settings,
  beside: ComponentState,
  runs,
} satisfies ToolClient;

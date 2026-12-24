/* What the tool says of itself to the pages (src/core/platform/client/statement.ts, ToolClient): gathered by tools.mjs. */
import type { ToolClient } from '../../../../../core/platform/client/statement';
import { settings } from './tool-settings';
import { TypesChecked } from './parts.tsx';

export const tool = {
  settings,
  beside: TypesChecked,
} satisfies ToolClient;

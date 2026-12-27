/* What the tool says of itself to the pages (src/core/client/contract/statement.ts, ToolClient): gathered by tools.mjs.
   The ADP tool language shows nothing itself: the pages read what the tool is called, the files it serves and its
   settings panel, and the IDE's part for languages does the rest. */
import type { ToolClient } from '../../../../../core/client/contract/statement';
import { named } from '../tool';
import { colors } from './colors';
import { settings } from './tool-settings';

export const tool = {
  named,
  settings: [...settings, colors.setting],
  look: colors.look,
} satisfies ToolClient;

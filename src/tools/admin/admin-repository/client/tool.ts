/* What the tool says of itself to the pages (src/tools/client/statement.ts, ToolClient): gathered by tools.mjs. */
import type { ToolClient } from '../../../client/statement';
import { repositoryProperties } from '../../admin-workspace/client/tools-properties';
import { calculate } from './tools-facts';
import { shows, view } from './tools-view';

export const tool = {
  view,
  shows,
  properties: repositoryProperties,
  menu: item => [{ label: 'Calculate Size', icon: 'clock', action: () => calculate(item) }],
} satisfies ToolClient;

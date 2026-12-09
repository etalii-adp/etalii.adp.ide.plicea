/* What the tool says of itself to the pages (src/core/tools/client/statement.ts, ToolClient): gathered by tools.mjs. */
import type { ToolClient } from '../../../client/statement';
import { repositoryProperties } from '../../admin-workspace/client/public';
import { calculate } from './tools-facts';
import { shows, view } from './tools-view';

export const tool = {
  view,
  shows,
  properties: repositoryProperties,
  menu: (item, host) => [{ label: 'Calculate Size', icon: 'clock', action: () => calculate(host, item) }],
} satisfies ToolClient;

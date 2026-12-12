/* What the tool says of itself to the pages (src/tools/_client/statement.ts, ToolClient): gathered by tools.mjs. */
import type { ToolClient } from '../../../_client/statement';
import { repositoryProperties } from '../../admin-workspace/client/public';
import { calculate } from './facts';
import { shows, view } from './view';

export const tool = {
  view,
  shows,
  properties: repositoryProperties,
  menu: (item, host) => [{ label: 'Calculate Size', icon: 'clock', action: () => calculate(host, item) }],
} satisfies ToolClient;

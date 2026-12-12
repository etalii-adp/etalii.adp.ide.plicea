/* What the tool says of itself to the pages (src/tools/_client/statement.ts, ToolClient): gathered by tools.mjs. */
import type { ToolClient } from '../../../_client/statement';
import { calculate } from '../../admin-repository/client/public';
import { view } from './view';
import { properties } from './properties';

/* a level names its table alone: it shows as that and as Text */
export const tool = {
  view,
  shows: [],
  properties,
  menu: (item, host) => [{ label: 'Calculate Size', icon: 'clock', action: () => calculate(host, item) }],
} satisfies ToolClient;

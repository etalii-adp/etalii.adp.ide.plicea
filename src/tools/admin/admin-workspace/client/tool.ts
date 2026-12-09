/* What the tool says of itself to the pages (src/tools/client/statement.ts, ToolClient): gathered by tools.mjs. */
import type { ToolClient } from '../../../client/statement';
import { calculate } from '../../admin-repository/client/tools-facts';
import { view } from './tools-view';
import { properties } from './tools-properties';

/* a level names its table alone: it shows as that and as Text */
export const tool = {
  view,
  shows: [],
  properties,
  menu: item => [{ label: 'Calculate Size', icon: 'clock', action: () => calculate(item) }],
} satisfies ToolClient;

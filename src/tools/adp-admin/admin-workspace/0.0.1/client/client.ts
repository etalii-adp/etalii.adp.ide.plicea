/* What the tool says of itself to the pages (src/core/client/contract/statement.ts, ToolClient): gathered by tools.mjs. */
import type { ToolClient } from '../../../../../core/client/contract/statement';
import { calculate } from '../../../admin-repository/0.0.1/client/public';
import { view } from './view.tsx';
import { properties } from './properties';

/* a level names its table alone: it shows as that and as Text */
export const tool = {
  view,
  shows: [],
  properties,
  menu: (item, host) => [
    {
      label: 'Calculate Size',
      icon: 'clock',
      action: () => {
        calculate(host, item);
      },
    },
  ],
} satisfies ToolClient;

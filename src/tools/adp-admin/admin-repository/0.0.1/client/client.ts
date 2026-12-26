/* What the tool says of itself to the pages (src/core/client/contract/statement.ts, ToolClient): gathered by tools.mjs. */
import type { ToolClient } from '../../../../../core/client/contract/statement';
import { calculate } from './facts';
import { repositoryProperties } from './properties';
import { shows, view } from './view';

export const tool = {
  view,
  shows,
  properties: repositoryProperties,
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

/* What the tool says of itself to the pages (src/tools/client/statement.ts, ToolClient): gathered by tools.mjs. */
import type { ToolClient } from '../../../client/statement';
import { view, shows, thumb } from './view';

export const tool = {
  view,
  shows,
  thumb,
  /* the context menu of a causal loop diagram's file: its visualization, as its canvas offers it too */
  menu: (item, host) => [
    {
      label: 'Generate visualization',
      icon: 'motion',
      action: () => void import('./visualize').then(({ visualize }) => visualize(host, item)),
    },
  ],
} satisfies ToolClient;

/* What the tool says of itself to the pages (src/core/client/contract/statement.ts, ToolClient): gathered by tools.mjs. It
   adds Visualize to the ways a causal loop diagram shows in, right of Text and Diagram, and Generate visualization to
   the context menu of its file. */
import type { ToolClient } from '../../../../../core/client/contract/statement';
import { kind } from '../../../knowledge-causal-loop/0.0.1/public';
import { view } from './view';

export const tool = {
  adds: [
    {
      kind: kind.name,
      way: 'visualize',
      view,
      menu: (item, host) => [
        {
          label: 'Generate visualization',
          icon: 'motion',
          action: () => void import('./visualize').then(({ visualize }) => visualize(host, item)),
        },
      ],
    },
  ],
} satisfies ToolClient;

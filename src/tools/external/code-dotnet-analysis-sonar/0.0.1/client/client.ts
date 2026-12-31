/* What the tool says of itself to the pages (src/core/client/contract/statement.ts, ToolClient): gathered by tools.mjs. It
   is a tool a person adds to a .NET solution or a .NET project (Add Tool in its context menu, kept in its .adp under
   tools), and only there it adds Analysis to the ways the item shows in, Run Analysis to its context menu and Analysis of
   it to the run widget of the title bar. Its settings panel says which SonarQube it asks (tool-settings.ts). */
import type { MenuEntry, RunConfiguration } from '../../../../../core/client/portal/tool/kit';
import type { AddedWay, ToolClient } from '../../../../../core/client/contract/statement';
import { kind as solution } from '../../../code-dotnet-solution/0.0.1/public';
import { kind as project } from '../../../code-dotnet-project/0.0.1/public';
import { named } from '../tool';
import { settings } from './tool-settings';
import { view } from './view';

/* its name as a person adds it */
const ADDED = '.NET Sonar analysis';

const adds: readonly AddedWay[] = [solution.name, project.name].map(kind => ({
  kind,
  way: 'analysis',
  view,
  added: ADDED,
  guests: true,
  /* a guest of a collaboration looks at the last analysis, and runs none */
  menu: (item, host): readonly MenuEntry[] =>
    host.service.forGuest
      ? []
      : [
          {
            label: 'Run Analysis',
            icon: 'chart',
            action: () => {
              host.shell.openDoc(item, 'analysis');
              void import('./runs').then(({ startAnalysis }) => startAnalysis(host, item));
            },
          },
        ],
  runs: (items, host): readonly RunConfiguration[] =>
    (host.service.forGuest ? [] : items).map(item => ({
      id: `${item.id}:analysis`,
      label: `Analysis of ${item.name}`,
      icon: 'chart',
      group: '.NET Analysis',
      run: () => {
        host.shell.openDoc(item, 'analysis');
        void import('./runs').then(({ startAnalysis }) => startAnalysis(host, item));
      },
    })),
}));

export const tool = { named, adds, settings } satisfies ToolClient;

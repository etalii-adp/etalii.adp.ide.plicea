/* What the tool says of itself to the pages (src/core/platform/client/statement.ts, ToolClient): gathered by tools.mjs. It
   is a tool a person adds to a Node.js solution, a Node.js project, a group or an area (Add Tool in its context menu,
   kept in its .adp under tools), and only there it adds Tests to the ways the item shows in, right of its own, Run Tests
   to its context menu and Tests in it to the run widget of the title bar (Peter, 2026-12-21). */
import type { MenuEntry, RunConfiguration } from '../../../../../core/client/common/tool/kit';
import type { AddedWay, ToolClient } from '../../../../../core/platform/client/statement';
import { kind as solution } from '../../../code-nodejs-solution/0.0.1/public';
import { kind as project } from '../../../code-nodejs-project/0.0.1/public';
import { kind as group } from '../../../../adp-users/structure-group/0.0.1/public';
import { kind as area } from '../../../../adp-users/structure-area/0.0.1/public';
import { view } from './view';

/* the kinds a Tests view is added to: the solution and the project, and the levels that hold them */
const KINDS = [solution.name, project.name, group.name, area.name] as const;

/* its name as a person adds it */
const ADDED = 'Node.JS Tests';

const adds: readonly AddedWay[] = KINDS.map(kind => ({
  kind,
  way: 'tests',
  view,
  added: ADDED,
  menu: (item, host): readonly MenuEntry[] => [
    {
      label: 'Run Tests',
      icon: 'beaker',
      action: () => void import('./tests').then(({ runAll }) => runAll(host, item)),
    },
  ],
  /* each item it was added to runs its tests from the run widget, as WebStorm's All Tests in */
  runs: (items, host): readonly RunConfiguration[] =>
    items.map(item => ({
      id: `${item.id}:node-tests`,
      label: `Tests in ${item.name}`,
      icon: 'beaker',
      group: 'Node.js Tests',
      run: () => void import('./tests').then(({ runAll }) => runAll(host, item)),
    })),
}));

export const tool = { adds } satisfies ToolClient;

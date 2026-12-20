/* What the tool says of itself to the pages (src/core/platform/client/statement.ts, ToolClient): gathered by tools.mjs. It
   adds Tests to the ways a .NET solution, a .NET project, a group and an area show in, right of their own, and Run
   Tests to the context menu of each. */
import type { MenuEntry } from '../../../../../core/client/common/tool/kit';
import type { AddedWay, ToolClient } from '../../../../../core/platform/client/statement';
import { kind as solution } from '../../../code-net-solution/0.0.1/public';
import { kind as project } from '../../../code-net-project/0.0.1/public';
import { kind as group } from '../../../../adp-users/structure-group/0.0.1/public';
import { kind as area } from '../../../../adp-users/structure-area/0.0.1/public';
import { view } from './view';

/* the kinds a Tests view is added to: the solution and the project, and the levels that hold them */
const KINDS = [solution.name, project.name, group.name, area.name] as const;

const adds: readonly AddedWay[] = KINDS.map(kind => ({
  kind,
  way: 'tests',
  view,
  menu: (item, host): readonly MenuEntry[] => [
    {
      label: 'Run Tests',
      icon: 'beaker',
      action: () => void import('./tests').then(({ runAll }) => runAll(host, item)),
    },
  ],
}));

export const tool = { adds } satisfies ToolClient;

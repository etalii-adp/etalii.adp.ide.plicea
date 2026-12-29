/* What the tool says of itself to the pages (src/core/client/contract/statement.ts, ToolClient): gathered by tools.mjs. It
   is a tool a person adds to a Python solution, a Python project, a group or an area (Add Tool in its context menu, kept in
   its .adp under tools), and only there it adds Tests to the ways the item shows in, right of its own, Run Tests to its
   context menu and Tests in it to the run widget of the title bar (Peter, 2026-12-21). */
import type { ToolClient } from '../../../../../core/client/contract/statement';
import { kind as solution } from '../../../code-python-solution/0.0.1/public';
import { kind as project } from '../../../code-python-project/0.0.1/public';
import { kind as group } from '../../../../adp-users/structure-group/0.0.1/public';
import { kind as area } from '../../../../adp-users/structure-area/0.0.1/public';
import { addedTests } from '../../../../libraries/library-code-tests/0.0.1/client/public';

/* the kinds a Tests view is added to: the solution and the project, and the levels that hold them */
const KINDS = [solution.name, project.name, group.name, area.name] as const;

export const tool = {
  adds: addedTests({ kinds: KINDS, name: 'Python Tests', id: 'python-tests', load: () => import('./tests') }),
} satisfies ToolClient;

/* What the tool says of itself to the service (src/core/platform/service/statement.ts, ToolService): gathered by tools.mjs. */
import type { ToolService } from '../../../../../core/platform/service/statement';
import { withNotes } from '../../../../../core/platform/service/notes/with-notes';
import { form as collaborate } from './collaborate/collaborate';
import { checks as ownChecks } from './checks/checks';
import { agent as ownAgent } from './agent/agent';

const { agent, checks } = withNotes(
  { agent: ownAgent, checks: ownChecks },
  {
    called: 'graph view',
    zero: 'the top left corner of the drawing, as the places of the nodes are',
  },
);

export const tool = { agent, collaborate, checks } satisfies ToolService;

/* What the tool says of itself to the service (src/core/platform/service/statement.ts, ToolService): gathered by tools.mjs. */
import type { ToolService } from '../../../../../core/platform/service/statement';
import { withNotes } from '../../../../../core/platform/service/notes/with-notes';
import { form as collaborate } from './collaborate/collaborate';
import { checks as ownChecks } from './checks/checks';
import { items } from './items/items';
import { agent as ownAgent } from './agent/agent';

const { agent, checks } = withNotes(
  { agent: ownAgent, checks: ownChecks },
  {
    called: 'technology radar',
    zero: 'the top left corner of the diagram',
  },
);

export const tool = { agent, collaborate, checks, items } satisfies ToolService;

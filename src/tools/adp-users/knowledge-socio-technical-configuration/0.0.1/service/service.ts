/* What the tool says of itself to the service (src/core/platform/service/statement.ts, ToolService): gathered by tools.mjs. */
import type { ToolService } from '../../../../../core/platform/service/statement';
import { withNotes } from '../../../../../core/platform/service/notes/with-notes';
import { form as collaborate } from './collaborate/collaborate';
import { agent as ownAgent } from './agent/agent';
import { checks as ownChecks } from './checks/checks';
import { items } from './items/items';

const { agent, checks } = withNotes(
  { agent: ownAgent, checks: ownChecks },
  {
    called: 'socio-technical configuration',
    zero: 'the middle of its wheels where they stand in a circle',
  },
);

export const tool = { collaborate, agent, checks, items } satisfies ToolService;

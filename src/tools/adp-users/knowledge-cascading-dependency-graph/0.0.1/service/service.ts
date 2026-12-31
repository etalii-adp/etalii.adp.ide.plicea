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
    called: 'cascading dependency graph',
    zero: 'the place at x 0, y 0 of its elements',
    held: 'graph',
  },
);

export const tool = { collaborate, agent, checks, items } satisfies ToolService;

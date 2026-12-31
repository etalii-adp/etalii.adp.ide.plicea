/* What the tool says of itself to the service (src/core/platform/service/statement.ts, ToolService): gathered by tools.mjs. */
import type { ToolService } from '../../../../../core/platform/service/statement';
import { withNotes } from '../../../../../core/platform/service/notes/with-notes';
import { form as collaborate } from './collaborate/collaborate';
import { agent as ownAgent } from './agent/agent';
import { checks as ownChecks } from './checks/checks';
import { items } from './items/items';
import { NOTES } from '../format/notes';

const { agent, checks } = withNotes(
  { agent: ownAgent, checks: ownChecks },
  {
    called: 'behavior model',
    zero: 'the left of the tree and the top of its root',
    text: NOTES,
  },
);

export const tool = { collaborate, agent, checks, items } satisfies ToolService;

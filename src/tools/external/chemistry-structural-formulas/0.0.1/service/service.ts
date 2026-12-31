/* What the tool says of itself to the service (src/core/platform/service/statement.ts, ToolService): gathered by tools.mjs. */
import type { ToolService } from '../../../../../core/platform/service/statement';
import { withNotes } from '../../../../../core/platform/service/notes/with-notes';
import { form as collaborate } from './collaborate/collaborate';
import { checks as ownChecks } from './checks/checks';
import { agent as ownAgent } from './agent/agent';
import { items } from './items/items';
import { NOTES } from '../format/notes';

const { agent, checks } = withNotes(
  { agent: ownAgent, checks: ownChecks },
  {
    called: 'structural formula',
    zero: 'the place of the atoms at x 0, y 0',
    text: NOTES,
  },
);

export const tool = { collaborate, checks, agent, items } satisfies ToolService;

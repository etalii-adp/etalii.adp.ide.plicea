/* What the tool says of itself to the service (src/core/platform/service/statement.ts, ToolService): gathered by tools.mjs. */
import type { ToolService } from '../../../../../core/platform/service/statement';
import { withNotes } from '../../../../../core/platform/service/notes/with-notes';
import type { NotesAcross } from '../../../../../core/platform/service/notes/agent';
import type { TimelineDocument } from '../document';
import { spanOf } from '../format/operations';
import { MINUTE, today } from '../format/times';
import { form as collaborate } from './collaborate/collaborate';
import { agent as ownAgent } from './agent/agent';
import { checks as ownChecks } from './checks/checks';
import { items } from './items/items';

/* a note stands at a time, since the time of a timeline is drawn wider and narrower */
const ACROSS: NotesAcross = {
  unit: 'whole minutes',
  zero: '1 January 1970 at 00:00 UTC',
  start: doc => (spanOf(doc as TimelineDocument)?.first ?? today()) / MINUTE,
};

const { agent, checks } = withNotes(
  { agent: ownAgent, checks: ownChecks },
  {
    called: 'timeline',
    zero: 'the top of row 0',
    across: ACROSS,
  },
);

export const tool = { collaborate, agent, checks, items } satisfies ToolService;

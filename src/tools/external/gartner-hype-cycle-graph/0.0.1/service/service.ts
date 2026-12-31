/* What the tool says of itself to the service (src/core/platform/service/statement.ts, ToolService): gathered by tools.mjs. */
import type { ToolService } from '../../../../../core/platform/service/statement';
import { withNotes } from '../../../../../core/platform/service/notes/with-notes';
import type { NotesAcross } from '../../../../../core/platform/service/notes/agent';
import type { HypeGraphDocument } from '../document';
import { FIFTHS, monthsOf } from '../format/months';
import { form as collaborate } from './collaborate/collaborate';
import { checks as ownChecks } from './checks/checks';
import { items } from './items/items';
import { agent as ownAgent } from './agent/agent';

/* a note stands at a month, as what it is about does */
const ACROSS: NotesAcross = {
  unit: 'fifths of a month',
  zero: 'January of the year 0 (a year is 60)',
  start: doc => Math.min(...monthsOf(doc as HypeGraphDocument)) * FIFTHS,
};

const { agent, checks } = withNotes(
  { agent: ownAgent, checks: ownChecks },
  {
    called: 'hype cycle graph',
    zero: 'the top of row 0',
    across: ACROSS,
  },
);

export const tool = { agent, collaborate, checks, items } satisfies ToolService;

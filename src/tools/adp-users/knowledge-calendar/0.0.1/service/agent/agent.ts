/* What a calendar offers the agent a person set (src/core/platform/service/agent.ts): the calendar in words, and the
   functions that find, add, change, skip, import and take away its entries, as a person does them in its views. An
   entry is named by its id, or by its title where no other has it. Nothing here reads a disk. */
import type { AgentForm } from '../../../../../../core/platform/service/agent';
import { withMeta } from '../../../../../../core/platform/service/agent-kit';
import { readCalendar, writeCalendar } from '../../disk/file';
import { type Doc, describe } from './describe';
import { functions } from './functions';
import { meta } from './meta';

export const agent: AgentForm<Doc> = {
  name: 'calendar',
  about:
    'A calendar holds entries, each with a title, a start and an end, and where wanted a description in Markdown, tags, a colour, an icon and how it recurs. An entry either takes entire days (its start and end are days, and the end is the last of them) or has times. Entries may overlap. A recurring entry is one entry: change_entry changes every time it is there, and skip_occurrence leaves out or moves one. Look with find_entries at what is planned before you add something at a time, and say so where it overlaps. Never make up a time somebody did not give.',
  read: readCalendar,
  write: writeCalendar,
  describe,
  functions: withMeta(functions, meta),
};

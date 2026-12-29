/* What each function of the calendar's agent statement tells the agent beside its name, description and parameters
   (src/core/platform/service/agent.ts, AgentFunctionMeta): its title, what calling it does, and when to use it. */
import type { AgentFunctionMeta } from '../../../../../../core/platform/service/agent';

export const meta: Readonly<Record<string, AgentFunctionMeta>> = {
  find_entries: {
    title: 'Find calendar entries',
    effect: { does: 'reads' },
    when: 'Use it to see what is planned between two days, with every time an entry recurs, or to find entries by their words or a tag.',
    examples: [
      { from: '2027-01-04', to: '2027-01-10' },
      { words: 'maintenance', tag: 'field' },
    ],
  },
  add_entry: {
    title: 'Add a calendar entry',
    effect: { does: 'adds' },
    examples: [
      { title: 'Stand-up', start: '2027-01-04 09:00', end: '2027-01-04 09:15', repeats: 'weekly on Monday, Thursday' },
      { title: 'Trade fair', start: '2027-03-02', end: '2027-03-05', colour: 'orange', tags: ['sales'] },
    ],
  },
  change_entry: {
    title: 'Change a calendar entry',
    effect: { does: 'changes' },
    when: 'Use it to rename an entry, put it at another time, or change how it recurs, looks or is described.',
  },
  skip_occurrence: {
    title: 'Skip a time of a calendar entry',
    effect: { does: 'changes' },
    when: 'Use it to leave out one time of an entry that recurs, or to move that one alone.',
    examples: [
      { entry: 'Stand-up', day: '2027-01-07' },
      { entry: 'Stand-up', day: '2027-01-07', move_to: '2027-01-08 10:00' },
    ],
  },
  import_entries: {
    title: 'Import calendar entries',
    effect: { does: 'adds' },
    when: 'Use it rather than add_entry to bring many entries in with one call, as from a planning read before.',
    examples: [{ entries: [{ title: 'Kick-off', start: '2027-01-04 10:00' }] }],
  },
  set_details: { title: 'Set the details of a calendar', effect: { does: 'changes' } },
  remove_entry: { title: 'Remove a calendar entry', effect: { does: 'removes' } },
};

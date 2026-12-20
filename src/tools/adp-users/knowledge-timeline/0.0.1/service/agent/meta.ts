/* What each function of the timeline's agent statement tells the agent beside its name, description and parameters
   (src/core/platform/service/agent.ts, AgentFunctionMeta): its title, what calling it does, and when to use it. */
import type { AgentFunctionMeta } from '../../../../../../core/platform/service/agent';

export const meta: Readonly<Record<string, AgentFunctionMeta>> = {
  add_element: { title: 'Add a timeline element', effect: { does: 'adds' } },
  import_elements: {
    title: 'Import timeline elements',
    effect: { does: 'adds' },
    when: 'Use it rather than add_element to add many elements in one call, as from a list, a table or a text read before.',
    examples: [
      {
        elements: [
          { label: 'Pilot', begin: '2027-01-04', end: '2027-03-01', key: 'pilot' },
          { label: 'Go live', begin: '2027-04-01', after: 'pilot' },
        ],
        arrange: true,
      },
    ],
  },
  change_element: { title: 'Change a timeline element', effect: { does: 'changes' } },
  move_element: {
    title: 'Move a timeline element in time',
    effect: { does: 'changes', repeatable: false },
    when: 'It moves by a number of days, not to a date: calling it twice moves twice as far. To set a date, use change_element.',
  },
  connect_elements: { title: 'Connect two timeline elements', effect: { does: 'adds' } },
  change_connection: { title: 'Change a timeline connection', effect: { does: 'changes' } },
  remove_connection: { title: 'Remove a timeline connection', effect: { does: 'removes' } },
  remove_element: { title: 'Remove a timeline element', effect: { does: 'removes' } },
  arrange: { title: 'Arrange the timeline rows', effect: { does: 'changes' } },
};

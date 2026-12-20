/* What each function of the organization structure's agent statement tells the agent beside its name, description and
   parameters (src/core/platform/service/agent.ts, AgentFunctionMeta): its title, what calling it does, and when to use it. */
import type { AgentFunctionMeta } from '../../../../../../core/platform/service/agent';

export const meta: Readonly<Record<string, AgentFunctionMeta>> = {
  add_unit: { title: 'Add an organization unit', effect: { does: 'adds' } },
  import_units: {
    title: 'Import organization units',
    effect: { does: 'adds' },
    when: 'Use it rather than add_unit to add several units in one call, as a whole organization or a team with its people.',
    examples: [
      {
        units: [
          { name: 'Acme', type: 'organization', key: 'acme', lead: 'Ada Lovelace' },
          { name: 'Engineering', type: 'department', key: 'eng', under: 'acme' },
          { name: 'Grace Hopper', type: 'person', under: 'eng', role: 'Engineer' },
          { name: 'Security board', type: 'committee' },
        ],
      },
    ],
  },
  change_unit: { title: 'Change an organization unit', effect: { does: 'changes' } },
  move_unit: {
    title: 'Move an organization unit',
    effect: { does: 'changes' },
    when: 'Use it to put a unit under another, at the top, or in another place among the units beside it.',
  },
  remove_unit: { title: 'Remove an organization unit', effect: { does: 'removes' } },
  add_line: {
    title: 'Add a line between organization units',
    effect: { does: 'adds' },
    when: 'Use it for what the hierarchy does not say: a dotted line of reporting, a membership of a logical unit, or working together.',
  },
  change_line: { title: 'Change a line between organization units', effect: { does: 'changes' } },
  remove_line: { title: 'Remove a line between organization units', effect: { does: 'removes' } },
};

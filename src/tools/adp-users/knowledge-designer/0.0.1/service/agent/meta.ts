/* What each function of the knowledge table's agent statement tells the agent beside its name, description and
   parameters (src/core/platform/service/agent.ts, AgentFunctionMeta): its title, what calling it does, when to use it, and
   examples. */
import type { AgentFunctionMeta } from '../../../../../../core/platform/service/agent';

export const meta: Readonly<Record<string, AgentFunctionMeta>> = {
  add_property: {
    title: 'Add a table property',
    effect: { does: 'adds' },
    examples: [
      { name: 'Status', type: 'selection', options: ['Open', 'Done'] },
      { name: 'Due', type: 'date' },
    ],
  },
  change_property: { title: 'Rename or retype a table property', effect: { does: 'changes' } },
  set_relation: {
    title: 'Set what a relation names',
    effect: { does: 'changes' },
    when: 'To change what a relation names, how many a cell holds, or the property its rows are shown and searched by.',
    examples: [
      { property: 'Team', shows: 'Role' },
      { property: 'Owner', target: 'project', holds: 'one' },
    ],
  },
  set_rollup: {
    title: 'Set what a rollup shows',
    effect: { does: 'changes' },
    when: 'After add_property with type rollup, or to change what a rollup fetches, shows or calculates.',
    examples: [
      { property: 'Owners', via: 'Team', shows: 'role', calculate: 'count-unique' },
      { property: 'Path', via: 'itself', shows: '/', nameFrom: 'Code' },
    ],
  },
  remove_property: { title: 'Remove a table property', effect: { does: 'removes' } },
  add_option: { title: 'Add an option to a selection', effect: { does: 'adds' } },
  remove_option: { title: 'Remove an option of a selection', effect: { does: 'removes' } },
  add_row: { title: 'Add a table row', effect: { does: 'adds' }, examples: [{ title: 'Replace the old meters' }] },
  import_rows: {
    title: 'Import table rows',
    effect: { does: 'adds' },
    when: 'Use it rather than add_row and set_cell to add many rows with their cells in one call, as from a CSV, a spreadsheet or a list read before. Add the properties first, or set add_properties.',
    examples: [
      {
        columns: ['Name', 'Status', 'Tags'],
        rows: [
          ['Replace the old meters', 'Open', 'Field work; Urgent'],
          ['Read the meters', 'Done', ''],
        ],
      },
    ],
  },
  set_cell: {
    title: 'Set table cells',
    effect: { does: 'changes' },
    when: 'Use value for one value, and values for a multiple selection or a relation that holds several.',
    examples: [
      { rows: ['Replace the old meters'], property: 'Status', value: 'Done' },
      { rows: ['Replace the old meters'], property: 'Tags', values: ['Field work', 'Urgent'] },
    ],
  },
  remove_rows: { title: 'Remove table rows', effect: { does: 'removes' } },
  add_view: { title: 'Add or rename a table view', effect: { does: 'adds' } },
  remove_item_from_cell: {
    title: 'Take an option or a related row out of cells',
    effect: { does: 'removes' },
    when: 'Use it to take one of several out; set_cell with an empty value empties a cell.',
  },
};

/* What each function of the Jupyter notebook's agent statement tells the agent beside its name, description and
   parameters (src/core/platform/service/agent.ts, AgentFunctionMeta): its title, what calling it does, and when to use
   it (etalii.adp spec 123, contracts/agent.md). */
import type { AgentFunctionMeta } from '../../../../../../core/platform/service/agent';

export const meta: Readonly<Record<string, AgentFunctionMeta>> = {
  read_notebook: {
    title: 'Read the notebook',
    effect: { does: 'reads', repeatable: true },
    when: 'Read it first: it lists every cell by its number and id, with its type and first line.',
  },
  read_cell: {
    title: 'Read a cell with its outputs',
    effect: { does: 'reads', repeatable: true },
    examples: [{ cell: '#2' }],
  },
  add_cell: {
    title: 'Add a cell',
    effect: { does: 'adds' },
    examples: [
      { type: 'markdown', source: '## Results\n\nThe mean is $\\bar{x} = 4.2$.', after: '#1' },
      { type: 'code', source: 'import pandas as pd\ndf = pd.read_csv("data.csv")\ndf.head()' },
    ],
  },
  change_cell: { title: 'Change a cell', effect: { does: 'changes', repeatable: true } },
  move_cells: { title: 'Move cells', effect: { does: 'changes' } },
  split_cell: { title: 'Split a cell in two', effect: { does: 'changes' } },
  merge_cells: { title: 'Merge cells', effect: { does: 'changes' } },
  remove_cells: { title: 'Remove cells', effect: { does: 'removes' } },
  clear_outputs: { title: 'Clear outputs', effect: { does: 'changes', repeatable: true } },
  set_metadata: {
    title: 'Set the title, authors or kernel of the notebook',
    effect: { does: 'changes', repeatable: true },
    examples: [
      { field: 'authors', names: ['Ada Lovelace'] },
      { field: 'kernel', value: 'python3' },
    ],
  },
  set_metadata_field: {
    title: 'Set a field of the metadata',
    effect: { does: 'changes' },
    examples: [{ cell: '#2', field: ['slideshow', 'slide_type'], text: 'slide' }],
  },
  upgrade_notebook: {
    title: 'Upgrade the notebook to nbformat 4.5',
    effect: { does: 'changes' },
    when: 'Use it where read_notebook says the file is of an older version.',
  },
  give_cell_ids: {
    title: 'Give every cell its own id',
    effect: { does: 'changes' },
    when: 'Use it where the problems say that cells have no id, or the same one.',
  },
};

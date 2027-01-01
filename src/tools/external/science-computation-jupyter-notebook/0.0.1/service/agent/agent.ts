/* What a Jupyter notebook offers the agent a person set (src/core/platform/service/agent.ts; etalii.adp spec 123,
   FR-057 and contracts/agent.md): the notebook in words, a cell with its outputs as text, and the functions that change
   it as the Toolbox, the Properties, the keys and the context menus do, through the same changes of its text
   (format/edit.ts). A cell is named by its id or by its number as #3. Every parameter is of its own type, none a JSON
   text. Each change answers what it made, and what is wrong with the notebook afterwards. Running cells is the person's:
   the agent runs them only behind its setting, with run_cells of the service (FR-058, service/calls/agent-runs.ts). Nothing here reads a disk. */
import type { AgentForm } from '../../../../../../core/platform/service/agent';
import { type Doc, describe } from './arguments';
import { withMeta } from '../../../../../../core/platform/service/agent-kit';
import { functions } from './functions';
import { readNotebook } from '../../format/model';
import { meta } from './meta';

export const agent: AgentForm<Doc> = {
  name: 'notebook',
  about:
    'A Jupyter notebook (.ipynb, nbformat 4.5) is a list of cells: code, Markdown (with math in LaTeX between $ signs) and raw text, each with an id; a code cell keeps the outputs its last run left. Read it with read_notebook first and a cell with read_cell. Change it with add_cell, change_cell, move_cells, split_cell, merge_cells, remove_cells, clear_outputs, set_metadata and set_metadata_field; upgrade_notebook and give_cell_ids put an older file right. Name a cell by its id or its number as #3. Cells are run by the person; run_cells runs them only where the person let the agent in the settings, with Jupyter. Write code they can run as it stands.',
  read: source => source,
  write: doc => doc,
  unread: doc => readNotebook(doc).fault?.message,
  describe,
  functions: withMeta(functions, meta),
};

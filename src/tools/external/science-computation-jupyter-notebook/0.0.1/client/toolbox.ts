/* What the Toolbox offers a notebook (etalii.adp spec 123, FR-030): a code cell, a Markdown cell and a raw cell, each
   added after the cell that is chosen (at the end where none is), by a double click or a drop between cells. */
import type { ToolboxGroup } from '../../../../../core/client/common/tool/kit';
import type { CellKind } from '../format/model';

export const CELL_ENTRIES: ReadonlyArray<{ id: string; type: CellKind; label: string; icon: string; colour: string }> =
  [
    { id: 'cell:code', type: 'code', label: 'Code cell', icon: 'code', colour: 'blue' },
    { id: 'cell:markdown', type: 'markdown', label: 'Markdown cell', icon: 'text', colour: 'green' },
    { id: 'cell:raw', type: 'raw', label: 'Raw cell', icon: 'braces', colour: 'muted' },
  ];

/** The type of cell an entry of the Toolbox adds, by its id. */
export const typeOfEntry = (entry: string): CellKind | undefined => CELL_ENTRIES.find(one => one.id === entry)?.type;

/** The groups of the Toolbox. */
export const toolboxGroups = (): readonly ToolboxGroup[] => [
  {
    title: 'Cells',
    entries: CELL_ENTRIES.map(({ id, label, icon, colour }) => ({ id, label, icon, colour })),
  },
];

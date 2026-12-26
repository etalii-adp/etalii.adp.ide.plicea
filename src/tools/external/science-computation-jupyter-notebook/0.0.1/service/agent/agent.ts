/* What a Jupyter notebook offers the agent a person set (src/core/platform/service/agent.ts; etalii.adp spec 123,
   FR-057 and contracts/agent.md): the notebook in words, a cell with its outputs as text, and the functions that change
   it as the Toolbox, the Properties, the keys and the context menus do, through the same changes of its text
   (format/edit.ts). A cell is named by its id or by its number as #3. Every parameter is of its own type, none a JSON
   text. Each change answers what it made, and what is wrong with the notebook afterwards. Running cells is the person's:
   the agent runs none (FR-058). Nothing here reads a disk. */
import type {
  AgentDone,
  AgentForm,
  AgentFunction,
  AgentParameter,
} from '../../../../../../core/platform/service/agent';
import { agentFunction as fn, textArg, textsArg, withMeta } from '../../../../../../core/platform/service/agent-kit';
import { findingsOf, type Finding } from '../../format/validate';
import {
  addCell,
  clearOutputs,
  editable,
  mergeCells,
  moveCells,
  removeCells,
  setCellMetadata,
  setHidden,
  setNotebookMetadata,
  setSource,
  setTags,
  setType,
  splitCell,
} from '../../format/edit';
import {
  cellNamed,
  CELL_TYPES,
  kernelOf,
  languageOf,
  readNotebook,
  type Cell,
  type CellType,
  type Notebook,
} from '../../format/model';
import { outputSaid } from '../../format/outputs';
import { givenIds, upgraded } from '../../format/upgrade';
import { meta } from './meta';
import { present } from '../../../../../../core/platform/present';

type Doc = string;
type Args = Readonly<Record<string, unknown>>;

const KERNELS: Readonly<Record<string, { display_name: string; language: string }>> = {
  python3: { display_name: 'Python 3 (ipykernel)', language: 'python' },
  ir: { display_name: 'R', language: 'R' },
  'julia-1.11': { display_name: 'Julia 1.11', language: 'julia' },
};

/* the metadata that change_cell and set_metadata set in their own way */
const CELL_OWN: readonly string[] = ['tags', 'jupyter'];
const NOTEBOOK_OWN: readonly string[] = ['title', 'authors', 'kernelspec'];

/* the parameters several functions share */
const CELL: AgentParameter = {
  type: 'string',
  minLength: 1,
  maxLength: 70,
  description: 'A cell, by its id or by its number as #3 (from 1), as read_notebook lists them.',
};
const CELLS: AgentParameter = {
  type: 'array',
  items: { type: 'string', minLength: 1, maxLength: 70 },
  minItems: 1,
  maxItems: 1000,
  description: 'Cells, each by its id or by its number as #3, as read_notebook lists them.',
};
const TYPE: AgentParameter = { type: 'string', enum: [...CELL_TYPES], description: 'The type of the cell.' };
const SOURCE: AgentParameter = {
  type: 'string',
  maxLength: 200_000,
  description: "The source of the cell: code in the notebook's language, Markdown (with $math$ in LaTeX), or raw text.",
};
const TAGS: AgentParameter = {
  type: 'array',
  items: { type: 'string', minLength: 1, maxLength: 100 },
  maxItems: 50,
  description: 'The tags of the cell; an empty list takes them away.',
};

/* a cell a parameter names, or a word on how to name one */
function cellOf(notebook: Notebook, named: string): Cell {
  const cell = cellNamed(notebook, named);
  if (!cell) {
    throw new Error(
      `No cell is "${named}". Name a cell by its id or by its number as #3 (the notebook has ${notebook.cells.length}); read_notebook lists them.`,
    );
  }
  return cell;
}
function cellsOf(notebook: Notebook, args: Args, name: string): Cell[] {
  const named = textsArg(args, name);
  return named.map(one => cellOf(notebook, one));
}
function typeArg(args: Args, name: string, optional = false): CellType | undefined {
  const value = args[name];
  if ((value === undefined || value === null) && optional) {
    return undefined;
  }
  if (typeof value === 'string' && (CELL_TYPES as readonly string[]).includes(value)) {
    return value as CellType;
  }
  throw new Error(`${name} is one of ${CELL_TYPES.join(', ')}.`);
}
function sourceArg(args: Args, name: string, optional = false): string | undefined {
  const value = args[name];
  if ((value === undefined || value === null) && optional) {
    return undefined;
  }
  if (typeof value === 'string') {
    return value;
  }
  throw new Error(`${name} is a text.`);
}
function booleanArg(args: Args, name: string): boolean | undefined {
  const value = args[name];
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value === 'boolean') {
    return value;
  }
  throw new Error(`${name} is true or false.`);
}
function lineArg(args: Args, name: string): number {
  const value = args[name];
  if (typeof value === 'number' && Number.isInteger(value) && value >= 2) {
    return value;
  }
  throw new Error(`${name} is a whole number from 2: the line where the second part starts.`);
}
/* where a cell goes: after a cell, before one, or at the start or the end (the end where nothing is said) */
function placeOf(notebook: Notebook, args: Args): number {
  const after = textArg(args, 'after', true);
  const before = textArg(args, 'before', true);
  const to = args.to;
  if ([after, before, to].filter(one => one !== '' && one !== undefined && one !== null).length > 1) {
    throw new Error('Say one of after, before or to.');
  }
  if (after) {
    return cellOf(notebook, after).index + 1;
  }
  if (before) {
    return cellOf(notebook, before).index;
  }
  if (to === 'start') {
    return 0;
  }
  if (to === undefined || to === null || to === 'end') {
    return notebook.cells.length;
  }
  throw new Error('to is start or end.');
}

const firstLine = (source: string): string => {
  const line = source.split('\n').find(one => one.trim()) ?? '';
  return line.length > 100 ? `${line.slice(0, 100)}…` : line;
};
const cellName = (cell: Cell): string => `#${cell.index + 1}${cell.id ? ` (${cell.id})` : ''}`;
const findingSaid = (finding: Finding): string =>
  `- ${finding.severity}: ${finding.message} (line ${finding.line}, column ${finding.column})`;

/** The notebook in words: its kernel, language and version, its metadata's fields, and each cell in a line. */
export function describe(doc: Doc): string {
  const notebook = readNotebook(doc);
  const findings = findingsOf(doc);
  if (notebook.fault) {
    return `The notebook is no JSON: ${findings[0]?.message ?? notebook.fault.message}. Change it as text first.`;
  }
  const kernel = kernelOf(notebook);
  const lines = [
    `Jupyter notebook of nbformat ${notebook.major ?? '?'}.${notebook.minor ?? '?'}, ${kernel ? `kernel ${kernel.name} (${kernel.display})` : 'no kernel named'}, language ${languageOf(notebook)}.`,
    `Metadata fields: ${Object.keys(notebook.metadata).join(', ') || 'none'}.`,
    `${notebook.cells.length} cell${notebook.cells.length === 1 ? '' : 's'}${notebook.cells.length ? ' (number, id, type, tags, outputs, first line):' : '.'}`,
    ...notebook.cells.map(
      cell =>
        `${cellName(cell)} ${cell.unknown ?? cell.type}${cell.tags.length ? ` [${cell.tags.join(', ')}]` : ''}${cell.type === 'code' ? `, ${cell.outputs.length} output${cell.outputs.length === 1 ? '' : 's'}${cell.count !== null ? `, run as [${cell.count}]` : ''}` : ''}: ${firstLine(cell.source) || '(empty)'}`,
    ),
  ];
  if (findings.length) {
    lines.push('', 'Problems:', ...findings.map(findingSaid));
  }
  return lines.join('\n');
}

/* the text after a change, and what is said of it: what it made, and what is wrong now */
function changed(
  doc: Doc,
  label: string,
  change: (notebook: Notebook) => { text: string; said: string },
): AgentDone<Doc> {
  const notebook = editable(doc);
  const done = change(notebook);
  const findings = findingsOf(done.text);
  const said = findings.length ? `${done.said} Problems now:\n${findings.map(findingSaid).join('\n')}` : done.said;
  return { said, document: done.text, label };
}

export const functions: ReadonlyArray<AgentFunction<Doc>> = [
  fn(
    'read_notebook',
    'Reads the notebook: its kernel, language and nbformat version, its metadata fields, and every cell by its number and id with its type, tags, outputs and first line, and what is wrong.',
    {},
    [],
    doc => ({ said: describe(doc) }),
  ),
  fn(
    'read_cell',
    'Reads a cell: its whole source, and its outputs as text (the plain text of each, streams, errors with their traceback, pictures by their size).',
    { cell: CELL },
    ['cell'],
    (doc, args) => {
      const notebook = readNotebook(doc);
      if (notebook.fault) {
        return { said: describe(doc) };
      }
      const cell = cellOf(notebook, textArg(args, 'cell'));
      const lines = [
        `Cell ${cellName(cell)}, ${cell.unknown ?? cell.type}${cell.tags.length ? `, tags ${cell.tags.join(', ')}` : ''}${cell.count !== null ? `, run as [${cell.count}]` : ''}.`,
        'Source:',
        cell.source || '(empty)',
      ];
      if (cell.type === 'code') {
        lines.push('', cell.outputs.length ? 'Outputs:' : 'No outputs.', ...cell.outputs.map(outputSaid));
      }
      const metadata = Object.entries(cell.metadata).filter(([name]) => name !== 'tags');
      if (metadata.length) {
        lines.push('', 'Metadata:', ...metadata.map(([name, value]) => `- ${name}: ${JSON.stringify(value)}`));
      }
      if (Object.keys(cell.attachments).length) {
        lines.push('', `Attachments: ${Object.keys(cell.attachments).join(', ')}.`);
      }
      return { said: lines.join('\n') };
    },
  ),
  fn(
    'add_cell',
    'Adds a cell of a type with its source, after or before a cell, or at the start or the end (the end where nothing is said). Answers its id.',
    {
      type: TYPE,
      source: SOURCE,
      after: CELL,
      before: CELL,
      to: { type: 'string', enum: ['start', 'end'], description: 'At the start or the end of the notebook.' },
      tags: TAGS,
    },
    ['type', 'source'],
    (doc, args) => {
      const type = present(typeArg(args, 'type'), "typeArg(args, 'type')");
      const source = present(sourceArg(args, 'source'), "sourceArg(args, 'source')");
      const tags = textsArg(args, 'tags').filter(Boolean);
      return changed(doc, 'Add cell', notebook => {
        const at = placeOf(notebook, args);
        const done = addCell(doc, at, type, source, { tags });
        return { text: done.text, said: `Added a ${type} cell #${at + 1} with the id ${done.id}.` };
      });
    },
  ),
  fn(
    'change_cell',
    'Changes a cell: its source, its type, its tags, and whether its input or its outputs are hidden. What is not given stays.',
    {
      cell: CELL,
      source: SOURCE,
      type: TYPE,
      tags: TAGS,
      hide_input: { type: 'boolean', description: 'Hides (true) or shows (false) the source of the cell.' },
      hide_outputs: { type: 'boolean', description: 'Hides (true) or shows (false) the outputs of a code cell.' },
    },
    ['cell'],
    (doc, args) => {
      const named = textArg(args, 'cell');
      const source = sourceArg(args, 'source', true);
      const type = typeArg(args, 'type', true);
      const tags = args.tags === undefined || args.tags === null ? undefined : textsArg(args, 'tags').filter(Boolean);
      const input = booleanArg(args, 'hide_input');
      const outputs = booleanArg(args, 'hide_outputs');
      if ([source, type, tags, input, outputs].every(one => one === undefined)) {
        throw new Error('Say what changes: source, type, tags, hide_input or hide_outputs.');
      }
      return changed(doc, 'Change cell', notebook => {
        const cell = cellOf(notebook, named);
        let text = doc;
        if (source !== undefined) {
          text = setSource(text, cell.index, source);
        }
        if (type !== undefined) {
          text = setType(text, cell.index, type);
        }
        if (tags !== undefined) {
          text = setTags(text, cell.index, tags);
        }
        if (input !== undefined) {
          text = setHidden(text, cell.index, 'source', input);
        }
        if (outputs !== undefined) {
          text = setHidden(text, cell.index, 'outputs', outputs);
        }
        return { text, said: `Changed cell ${cellName(cell)}.` };
      });
    },
  ),
  fn(
    'move_cells',
    'Moves cells, together and in their order, after or before a cell, or to the start or the end.',
    {
      cells: CELLS,
      after: CELL,
      before: CELL,
      to: { type: 'string', enum: ['start', 'end'], description: 'To the start or the end of the notebook.' },
    },
    ['cells'],
    (doc, args) =>
      changed(doc, 'Move cells', notebook => {
        const cells = cellsOf(notebook, args, 'cells');
        if (!cells.length) {
          throw new Error('Name the cells to move.');
        }
        if (args.after === undefined && args.before === undefined && args.to === undefined) {
          throw new Error('Say where they go: after, before or to.');
        }
        const at = placeOf(notebook, args);
        const moved = cells.map(cell => cell.id ?? cell.index);
        const text = moveCells(
          doc,
          cells.map(cell => cell.index),
          at,
        );
        const now = readNotebook(text);
        const numbers = now.cells.filter(cell => moved.includes(cell.id ?? -1)).map(cell => `#${cell.index + 1}`);
        return {
          text,
          said: `Moved ${cells.length} cell${cells.length === 1 ? '' : 's'}${numbers.length ? `; they are now ${numbers.join(', ')}` : ''}.`,
        };
      }),
  ),
  fn(
    'split_cell',
    'Splits a cell in two where a line of its source starts: the lines before stay, the rest is a new cell of its type after it.',
    {
      cell: CELL,
      line: {
        type: 'integer',
        minimum: 2,
        description: 'The line of the source where the second part starts, from 1.',
      },
    },
    ['cell', 'line'],
    (doc, args) => {
      const named = textArg(args, 'cell');
      const line = lineArg(args, 'line');
      return changed(doc, 'Split cell', notebook => {
        const cell = cellOf(notebook, named);
        const done = splitCell(doc, cell.index, line);
        return {
          text: done.text,
          said: `Split cell ${cellName(cell)}; the new cell #${cell.index + 2} has the id ${done.id}.`,
        };
      });
    },
  ),
  fn(
    'merge_cells',
    'Merges cells that stand one after another into the first, their sources joined; the outputs of a code cell are cleared.',
    { cells: { ...CELLS, minItems: 2 } },
    ['cells'],
    (doc, args) =>
      changed(doc, 'Merge cells', notebook => {
        const cells = cellsOf(notebook, args, 'cells');
        if (cells.length < 2) {
          throw new Error('Name two cells or more that stand one after another.');
        }
        const text = mergeCells(
          doc,
          cells.map(cell => cell.index),
        );
        const first = Math.min(...cells.map(cell => cell.index));
        return { text, said: `Merged ${cells.length} cells into cell #${first + 1}.` };
      }),
  ),
  fn('remove_cells', 'Removes cells.', { cells: CELLS }, ['cells'], (doc, args) =>
    changed(doc, 'Remove cells', notebook => {
      const cells = cellsOf(notebook, args, 'cells');
      if (!cells.length) {
        throw new Error('Name the cells to remove.');
      }
      return {
        text: removeCells(
          doc,
          cells.map(cell => cell.index),
        ),
        said: `Removed ${cells.map(cellName).join(', ')}.`,
      };
    }),
  ),
  fn(
    'clear_outputs',
    'Clears the outputs and run counts of code cells: of the cells named, or of every one where none are named.',
    { cells: { ...CELLS, minItems: 0 } },
    [],
    (doc, args) =>
      changed(doc, 'Clear outputs', notebook => {
        const cells = cellsOf(notebook, args, 'cells');
        return {
          text: clearOutputs(doc, cells.length ? cells.map(cell => cell.index) : undefined),
          said: cells.length ? `Cleared the outputs of ${cells.map(cellName).join(', ')}.` : 'Cleared every output.',
        };
      }),
  ),
  fn(
    'set_metadata',
    'Sets a field of the notebook: its title (value), its authors (names), or its kernel (value, by its name, as python3 or ir). An empty title or list takes it away.',
    {
      field: { type: 'string', enum: ['title', 'authors', 'kernel'], description: 'The field to set.' },
      value: {
        type: 'string',
        maxLength: 500,
        description: 'The title, or the name of the kernel; an empty title takes it away. Not for authors.',
      },
      names: {
        type: 'array',
        items: { type: 'string', minLength: 1, maxLength: 200 },
        maxItems: 100,
        description: 'The names of the authors, for the field authors; an empty list takes them away.',
      },
    },
    ['field'],
    (doc, args) => {
      const field = args.field;
      return changed(doc, 'Set metadata', () => {
        if (field === 'title') {
          const title = present(sourceArg(args, 'value'), "sourceArg(args, 'value')").trim();
          return {
            text: setNotebookMetadata(doc, ['title'], title || undefined),
            said: title ? `The notebook is titled "${title}".` : 'The notebook has no title.',
          };
        }
        if (field === 'authors') {
          if (!Array.isArray(args.names)) {
            throw new Error('Give the authors as names, a list of texts.');
          }
          const names = textsArg(args, 'names').filter(Boolean);
          return {
            text: setNotebookMetadata(doc, ['authors'], names.length ? names.map(name => ({ name })) : undefined),
            said: names.length ? `The authors are ${names.join(', ')}.` : 'The notebook names no authors.',
          };
        }
        if (field === 'kernel') {
          const name = textArg(args, 'value');
          const known = KERNELS[name];
          const spec = { name, display_name: known?.display_name ?? name, language: known?.language ?? name };
          const text = setNotebookMetadata(doc, ['kernelspec'], spec);
          return { text, said: `The notebook names the kernel ${name} (${spec.display_name}).` };
        }
        throw new Error('field is title, authors or kernel.');
      });
    },
  ),
  fn(
    'set_metadata_field',
    'Sets a field of the metadata of a cell, or of the notebook where no cell is named, as a tool reads it (scrolled, slideshow, vscode and so on), to one text, number, yes or no, or list of texts. With none of them the field is taken away. The tags of a cell and what of it is hidden are set with change_cell, and the title, the authors and the kernel of the notebook with set_metadata.',
    {
      cell: CELL,
      field: {
        type: 'array',
        items: { type: 'string', minLength: 1, maxLength: 100 },
        minItems: 1,
        maxItems: 5,
        description:
          'The name of the field; for one inside another the names from the outside in, as slideshow and slide_type.',
      },
      text: { type: 'string', maxLength: 4000, description: 'Its value where that is a text.' },
      number: { type: 'number', description: 'Its value where that is a number.' },
      flag: { type: 'boolean', description: 'Its value where that is true or false.' },
      texts: {
        type: 'array',
        items: { type: 'string', maxLength: 400 },
        maxItems: 100,
        description: 'Its value where that is a list of texts.',
      },
    },
    ['field'],
    (doc, args) => {
      const field = textsArg(args, 'field');
      const named = textArg(args, 'cell', true);
      if ((named ? CELL_OWN : NOTEBOOK_OWN).includes(field[0] ?? '')) {
        throw new Error(`${field[0]} is set with ${named ? 'change_cell' : 'set_metadata'}.`);
      }
      const given = [args.text, args.number, args.flag, args.texts].filter(one => one !== undefined && one !== null);
      if (given.length > 1) {
        throw new Error('Give one value: text, number, flag or texts.');
      }
      const [value] = given;
      const name = field.join('.');
      return changed(doc, 'Set metadata', notebook => {
        const cell = named ? cellOf(notebook, named) : undefined;
        const what = cell ? `cell ${cellName(cell)}` : 'the notebook';
        return {
          text: cell ? setCellMetadata(doc, cell.index, field, value) : setNotebookMetadata(doc, field, value),
          said:
            value === undefined
              ? `The ${name} of ${what} is taken away.`
              : `The ${name} of ${what} is ${JSON.stringify(value)}.`,
        };
      });
    },
  ),
  fn(
    'upgrade_notebook',
    'Brings a notebook of an older nbformat (3, or 4.0 to 4.4) to 4.5, as Upgrade Notebook does: its cells are given ids, and what nbformat 3 writes in another way is written as 4 does.',
    {},
    [],
    doc => {
      const text = upgraded(doc);
      if (text === doc) {
        throw new Error('The notebook is of nbformat 4.5 already.');
      }
      return { document: text, said: `Upgraded. ${describe(text)}`, label: 'Upgrade notebook' };
    },
  ),
  fn(
    'give_cell_ids',
    'Gives every cell without a valid id one, and every id that more cells have a new one after the first.',
    {},
    [],
    doc => {
      const text = givenIds(doc);
      if (text === doc) {
        throw new Error('Every cell has an id of its own already.');
      }
      return { document: text, said: `Every cell has an id of its own. ${describe(text)}`, label: 'Give cells ids' };
    },
  ),
];

export const agent: AgentForm<Doc> = {
  name: 'notebook',
  about:
    'A Jupyter notebook (.ipynb, nbformat 4.5) is a list of cells: code, Markdown (with math in LaTeX between $ signs) and raw text, each with an id; a code cell keeps the outputs its last run left. Read it with read_notebook first and a cell with read_cell. Change it with add_cell, change_cell, move_cells, split_cell, merge_cells, remove_cells, clear_outputs, set_metadata and set_metadata_field; upgrade_notebook and give_cell_ids put an older file right. Name a cell by its id or its number as #3. Cells are run by the person, not by the agent; write code they can run as it stands.',
  read: source => source,
  write: doc => doc,
  describe,
  functions: withMeta(functions, meta),
};

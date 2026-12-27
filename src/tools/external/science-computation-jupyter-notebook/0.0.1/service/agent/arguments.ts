/* How the agent names a cell of a notebook, its type, its source and a place among the cells, and how a notebook is
   told to it. */
import type { AgentDone, AgentParameter } from '../../../../../../core/platform/service/agent';
import {
  CELL_TYPES,
  type Cell,
  type CellKind,
  type Notebook,
  cellNamed,
  kernelOf,
  languageOf,
  readNotebook,
} from '../../format/model';
import { textArg, textsArg } from '../../../../../../core/platform/service/agent-kit';
import { type Finding, findingsOf } from '../../format/validate';
import { editable } from '../../format/edit';

export type Doc = string;
type Args = Readonly<Record<string, unknown>>;

export const KERNELS: Readonly<Record<string, { display_name: string; language: string }>> = {
  python3: { display_name: 'Python 3 (ipykernel)', language: 'python' },
  ir: { display_name: 'R', language: 'R' },
  'julia-1.11': { display_name: 'Julia 1.11', language: 'julia' },
};

/* the metadata that change_cell and set_metadata set in their own way */
export const CELL_OWN: readonly string[] = ['tags', 'jupyter'];
export const NOTEBOOK_OWN: readonly string[] = ['title', 'authors', 'kernelspec'];

/* the parameters several functions share */
export const CELL: AgentParameter = {
  type: 'string',
  minLength: 1,
  maxLength: 70,
  description: 'A cell, by its id or by its number as #3 (from 1), as read_notebook lists them.',
};
export const CELLS: AgentParameter = {
  type: 'array',
  items: { type: 'string', minLength: 1, maxLength: 70 },
  minItems: 1,
  maxItems: 1000,
  description: 'Cells, each by its id or by its number as #3, as read_notebook lists them.',
};
export const TYPE: AgentParameter = { type: 'string', enum: [...CELL_TYPES], description: 'The type of the cell.' };
export const SOURCE: AgentParameter = {
  type: 'string',
  maxLength: 200_000,
  description: "The source of the cell: code in the notebook's language, Markdown (with $math$ in LaTeX), or raw text.",
};
export const TAGS: AgentParameter = {
  type: 'array',
  items: { type: 'string', minLength: 1, maxLength: 100 },
  maxItems: 50,
  description: 'The tags of the cell; an empty list takes them away.',
};

/* a cell a parameter names, or a word on how to name one */
export function cellOf(notebook: Notebook, named: string): Cell {
  const cell = cellNamed(notebook, named);
  if (!cell) {
    throw new Error(
      `No cell is "${named}". Name a cell by its id or by its number as #3 (the notebook has ${notebook.cells.length}); read_notebook lists them.`,
    );
  }
  return cell;
}
/* The cells an argument of the agent names. */
export function cellsOf(notebook: Notebook, args: Args, name: string): Cell[] {
  const named = textsArg(args, name);
  return named.map(one => cellOf(notebook, one));
}
/* An argument of the agent that is a type of cell. */
export function typeArg(args: Args, name: string, optional = false): CellKind | undefined {
  const value = args[name];
  if ((value === undefined || value === null) && optional) {
    return undefined;
  }
  if (typeof value === 'string' && (CELL_TYPES as readonly string[]).includes(value)) {
    return value as CellKind;
  }
  throw new Error(`${name} is one of ${CELL_TYPES.join(', ')}.`);
}
/* An argument of the agent that is the source of a cell. */
export function sourceArg(args: Args, name: string, optional = false): string | undefined {
  const value = args[name];
  if ((value === undefined || value === null) && optional) {
    return undefined;
  }
  if (typeof value === 'string') {
    return value;
  }
  throw new Error(`${name} is a text.`);
}
/* An argument of the agent that is yes or no. */
export function booleanArg(args: Args, name: string): boolean | undefined {
  const value = args[name];
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value === 'boolean') {
    return value;
  }
  throw new Error(`${name} is true or false.`);
}
/* An argument of the agent that is a line of a cell. */
export function lineArg(args: Args, name: string): number {
  const value = args[name];
  if (typeof value === 'number' && Number.isInteger(value) && value >= 2) {
    return value;
  }
  throw new Error(`${name} is a whole number from 2: the line where the second part starts.`);
}
/* where a cell goes: after a cell, before one, or at the start or the end (the end where nothing is said) */
export function placeOf(notebook: Notebook, args: Args): number {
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
export const cellName = (cell: Cell): string => `#${cell.index + 1}${cell.id ? ` (${cell.id})` : ''}`;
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
export function changed(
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

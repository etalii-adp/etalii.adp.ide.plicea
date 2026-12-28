/* What a person, the Toolbox, the keys and the agent do to a notebook, each a change of its text by splices
   (etalii.adp spec 123, FR-026 to FR-035): a cell added, changed, moved, split, merged or taken away, its type, tags,
   hidden flags and metadata set, its outputs cleared or set by a run, and the notebook's metadata set. Each answers
   the text it is afterwards; a cell keeps everything of its JSON that the change is not about. A new cell gets an id of
   Plicea's shape (a base36 UUID, 25 characters, which the schema's pattern takes). Nothing here reads a disk. */
import { newShortGuidBeside } from '../../../../../core/platform/ids';
import { fieldOf, type JObject, type JValue } from './json';
import { readNotebook, type Cell, type CellKind, type Notebook } from './model';
import {
  applied,
  dumped,
  insertedInto,
  layoutOf,
  linesOf,
  memberRemoved,
  memberSet,
  removedFrom,
  replaced,
  type Splice,
} from './write';
import { textOrder } from '../../../../../core/platform/texts/order';
import { present } from '../../../../../core/platform/present';

/** The text of a notebook that can be changed: read, and with its cells where a notebook keeps them. */
export function editable(text: string): Notebook & { root: JObject } {
  const notebook = readNotebook(text);
  if (notebook.fault || !notebook.root) {
    throw new Error(
      `The notebook is no JSON (${notebook.fault?.message ?? 'it is empty'}), so it is changed in its text only.`,
    );
  }
  if (!notebook.cellList) {
    throw new Error('The notebook has no list of cells, so it is changed in its text only.');
  }
  return notebook as Notebook & { root: JObject };
}

/** A new cell's id, beside the notebook's others. */
export const newCellId = (notebook: Notebook): string => newShortGuidBeside(notebook.cells.map(cell => cell.id));

/** The JSON of a new cell of a type with a source, as nbformat 4.5 writes one. */
export function newCell(
  type: CellKind,
  source: string,
  id: string | undefined,
  extra?: { tags?: readonly string[] },
): {
  execution_count?: null;
  outputs?: never[];
  metadata: Record<string, unknown>;
  source: string[];
  id?: string;
  cell_type: CellKind;
} {
  const metadata: Record<string, unknown> = extra?.tags?.length ? { tags: [...extra.tags] } : {};
  return {
    cell_type: type,
    ...(id ? { id } : {}),
    metadata,
    source: linesOf(source),
    ...(type === 'code' ? { execution_count: null, outputs: [] } : {}),
  };
}

/** Whether the notebook keeps cell ids (nbformat 4.5 and later, or a cell already has one). */
const keepsIds = (notebook: Notebook): boolean =>
  (notebook.major ?? 4) > 4 || (notebook.minor ?? 0) >= 5 || notebook.cells.some(cell => cell.id !== undefined);

const cellAt = (notebook: Notebook, index: number): Cell => {
  const cell = notebook.cells[index];
  if (!cell) {
    throw new Error(`The notebook has no cell ${index + 1}.`);
  }
  return cell;
};
const objectOf = (cell: Cell): JObject => {
  if (cell.node.kind !== 'object') {
    throw new Error(`Cell ${cell.index + 1} is no JSON object.`);
  }
  return cell.node;
};

/** Adds a cell at an index (the end where it is the number of cells); answers the text and the new cell's id. */
export function addCell(
  text: string,
  index: number,
  type: CellKind,
  source = '',
  extra?: { tags?: readonly string[] },
): { text: string; id: string } {
  const notebook = editable(text);
  const layout = layoutOf(text);
  const id = newCellId(notebook);
  const at = Math.max(0, Math.min(index, notebook.cells.length));
  const splice = insertedInto(
    text,
    present(notebook.cellList, 'notebook.cellList'),
    at,
    newCell(type, source, keepsIds(notebook) ? id : undefined, extra),
    layout,
  );
  return { text: applied(text, [splice]), id };
}

/** Sets a text kept as one string or a list of lines, in the form it has (a list of lines where it is new). */
function textSet(text: string, object: JObject, key: string, value: string): Splice {
  const layout = layoutOf(text);
  const there = fieldOf(object, key);
  return there?.kind === 'string'
    ? replaced(text, there, value, layout)
    : memberSet(text, object, key, linesOf(value), layout);
}

/** Changes a cell's source. */
export function setSource(text: string, index: number, source: string): string {
  const notebook = editable(text);
  return applied(text, [textSet(text, objectOf(cellAt(notebook, index)), 'source', source)]);
}

/** Changes a cell's type: a code cell gets outputs and a count, others lose them (and a raw or Markdown cell keeps its
    attachments, a code cell has none). */
export function setType(text: string, index: number, type: CellKind): string {
  const notebook = editable(text);
  const cell = cellAt(notebook, index);
  if (cell.type === type && !cell.unknown) {
    return text;
  }
  const object = objectOf(cell);
  const layout = layoutOf(text);
  /* written again whole, as the members it has change, keeping its id, source and metadata */
  const next = newCell(type, cell.source, cell.id);
  const kept: Record<string, unknown> = { ...next };
  const metadata = fieldOf(object, 'metadata');
  const source = fieldOf(object, 'source');
  const attachments = fieldOf(object, 'attachments');
  const written = (value: JValue | undefined): RawJson | undefined =>
    value ? new RawJson(text.slice(value.start, value.end)) : undefined;
  if (metadata) {
    kept.metadata = written(metadata);
  }
  if (source) {
    kept.source = written(source);
  }
  if (type !== 'code' && attachments) {
    kept.attachments = written(attachments);
  }
  return applied(text, [
    { start: object.start, end: object.end, text: dumpedRaw(kept, layout, depthOfCell(text, object)) },
  ]);
}

/** A part of JSON kept as the text it was written in, put into a value that is written anew. */
class RawJson {
  readonly text: string;

  constructor(text: string) {
    this.text = text;
  }
}
function dumpedRaw(value: Record<string, unknown>, layout: ReturnType<typeof layoutOf>, depth: number): string {
  const inner = layout.step.repeat(depth + 1);
  const outer = layout.step.repeat(depth);
  const keys = Object.keys(value)
    .filter(key => value[key] !== undefined)
    .sort(textOrder);
  return `{${layout.eol}${keys
    .map(key => {
      const one = value[key];
      return `${inner}${JSON.stringify(key)}: ${one instanceof RawJson ? one.text : dumped(one, layout, depth + 1)}`;
    })
    .join(`,${layout.eol}`)}${layout.eol}${outer}}`;
}
const depthOfCell = (text: string, object: JObject): number => {
  const lineStart = text.lastIndexOf('\n', object.start - 1) + 1;
  const indent = present(
    /^[ \t]*/.exec(text.slice(lineStart, object.start)),
    '/^[ \\t]*/.exec(text.slice(lineStart, object.start))',
  )[0];
  return Math.round(indent.length / Math.max(1, layoutOf(text).step.length));
};

/** Sets a member of a cell's metadata (undefined takes it away); a path of two steps sets a member inside a member
    (jupyter.source_hidden). */
export function setCellMetadata(text: string, index: number, path: readonly string[], value: unknown): string {
  const notebook = editable(text);
  const object = objectOf(cellAt(notebook, index));
  return applied(
    text,
    [metadataSplice(text, object, path, value)].filter((one): one is Splice => !!one),
  );
}

/** Sets a member of the notebook's metadata (undefined takes it away). */
export function setNotebookMetadata(text: string, path: readonly string[], value: unknown): string {
  const notebook = editable(text);
  return applied(
    text,
    [metadataSplice(text, notebook.root, path, value)].filter((one): one is Splice => !!one),
  );
}

function metadataSplice(text: string, owner: JObject, path: readonly string[], value: unknown): Splice | undefined {
  const layout = layoutOf(text);
  const metadata = fieldOf(owner, 'metadata');
  if (metadata?.kind !== 'object') {
    if (value === undefined) {
      return undefined;
    }
    return memberSet(text, owner, 'metadata', nested(path, value), layout);
  }
  let object: JObject = metadata;
  for (let i = 0; i < path.length - 1; i++) {
    const next = fieldOf(object, present(path[i], 'path[i]'));
    if (next?.kind !== 'object') {
      if (value === undefined) {
        return undefined;
      }
      return memberSet(text, object, present(path[i], 'path[i]'), nested(path.slice(i + 1), value), layout);
    }
    object = next;
  }
  const last = present(path[path.length - 1], 'path[path.length - 1]');
  if (value === undefined) {
    if (
      object.members.length === 1 &&
      present(object.members[0], 'object.members[0]').key === last &&
      path.length > 1
    ) {
      /* the parent member would be left empty: it goes with it */
      const parent = path.slice(0, -1);
      return metadataSplice(text, owner, parent, undefined);
    }
    return memberRemoved(object, last);
  }
  return memberSet(text, object, last, value, layout);
}
const nested = (path: readonly string[], value: unknown): unknown =>
  path.reduceRight((inner, step) => ({ [step]: inner }), value);

/** Sets a cell's tags (none takes the member away). */
export const setTags = (text: string, index: number, tags: readonly string[]): string =>
  setCellMetadata(text, index, ['tags'], tags.length ? [...new Set(tags)] : undefined);

/** Hides or shows a cell's input or outputs, as JupyterLab keeps it (jupyter.source_hidden, jupyter.outputs_hidden). */
export const setHidden = (text: string, index: number, what: 'source' | 'outputs', hidden: boolean): string =>
  setCellMetadata(text, index, ['jupyter', `${what}_hidden`], hidden ? true : undefined);

/** Takes cells away, by their indexes. */
export function removeCells(text: string, indexes: readonly number[]): string {
  let now = text;
  for (const index of [...new Set(indexes)].sort((a, b) => b - a)) {
    const notebook = editable(now);
    cellAt(notebook, index);
    now = applied(now, [removedFrom(present(notebook.cellList, 'notebook.cellList'), index)]);
  }
  return now;
}

/** Moves cells, by their indexes, to stand together before the cell that is now at an index (the end where it is the
    number of cells), in their order; their JSON moves as it is written. */
export function moveCells(text: string, indexes: readonly number[], to: number): string {
  const sorted = [...new Set(indexes)].sort((a, b) => a - b);
  const notebook = editable(text);
  const written = sorted.map(index => {
    const node = cellAt(notebook, index).node;
    return now(text, node);
  });
  const before = sorted.filter(index => index < to).length;
  let after = removeCells(text, sorted);
  let at = Math.max(0, Math.min(to - before, notebook.cells.length - sorted.length));
  for (const one of written) {
    const next = editable(after);
    after = applied(after, [
      insertedInto(after, present(next.cellList, 'next.cellList'), at, undefined, layoutOf(after), one),
    ]);
    at++;
  }
  return after;
}
const now = (text: string, node: JValue): string => text.slice(node.start, node.end);

/** Splits a cell where its source's given line starts (from 1): the first part stays, the rest is a new cell of its
    type after it. Answers the text and the new cell's id. */
export function splitCell(text: string, index: number, line: number): { text: string; id: string } {
  const notebook = editable(text);
  const cell = cellAt(notebook, index);
  const lines = cell.source.split(/(?<=\n)/);
  if (line < 2 || line > lines.length) {
    throw new Error(`Cell ${index + 1} has no line ${line} to split it at.`);
  }
  const first = lines
    .slice(0, line - 1)
    .join('')
    .replace(/\n$/, '');
  const rest = lines.slice(line - 1).join('');
  const kept = setSource(text, index, first);
  return addCell(kept, index + 1, cell.type, rest);
}

/** Merges cells that stand one after another into the first, their sources joined by a line; the outputs of a code cell
    go, as JupyterLab does. */
export function mergeCells(text: string, indexes: readonly number[]): string {
  const sorted = [...new Set(indexes)].sort((a, b) => a - b);
  if (sorted.length < 2) {
    throw new Error('Merging needs two cells or more.');
  }
  if (sorted.some((index, i) => i > 0 && index !== present(sorted[i - 1], 'sorted[i - 1]') + 1)) {
    throw new Error('Only cells that stand one after another are merged.');
  }
  const notebook = editable(text);
  const source = sorted.map(index => cellAt(notebook, index).source.replace(/\n$/, '')).join('\n');
  let next = setSource(text, present(sorted[0], 'sorted[0]'), source);
  if (cellAt(notebook, present(sorted[0], 'sorted[0]')).type === 'code') {
    next = clearOutputs(next, [present(sorted[0], 'sorted[0]')]);
  }
  return removeCells(next, sorted.slice(1));
}

/** Clears the outputs and counts of code cells (of all where none are named). */
export function clearOutputs(text: string, indexes?: readonly number[]): string {
  const notebook = editable(text);
  const layout = layoutOf(text);
  const splices: Splice[] = [];
  for (const cell of notebook.cells) {
    if (indexes && !indexes.includes(cell.index)) {
      continue;
    }
    if (cell.type !== 'code' || cell.node.kind !== 'object') {
      continue;
    }
    const outputs = fieldOf(cell.node, 'outputs');
    if (outputs && !(outputs.kind === 'array' && !outputs.items.length)) {
      splices.push(replaced(text, outputs, [], layout));
    }
    const count = fieldOf(cell.node, 'execution_count');
    if (count && !(count.kind === 'literal' && count.value === null)) {
      splices.push(replaced(text, count, null, layout));
    }
  }
  return applied(text, splices);
}

/** Sets what a run of a code cell gave: its outputs, as nbformat keeps them, and its count. */
export function setRun(text: string, index: number, outputs: readonly unknown[], count: number | null): string {
  const notebook = editable(text);
  const cell = cellAt(notebook, index);
  if (cell.type !== 'code') {
    throw new Error(`Cell ${index + 1} is no code cell.`);
  }
  const withOutputs = applied(text, [memberSet(text, objectOf(cell), 'outputs', outputs, layoutOf(text))]);
  /* the count is set on the text the outputs made, so that two members put in never meet */
  const again = objectOf(cellAt(editable(withOutputs), index));
  const at = fieldOf(again, 'execution_count');
  const layout = layoutOf(withOutputs);
  return applied(withOutputs, [
    at ? replaced(withOutputs, at, count, layout) : memberSet(withOutputs, again, 'execution_count', count, layout),
  ]);
}

/* The fixes that are certain (etalii.adp spec 123, FR-014): cells without an id given one, ids that recur given new
   ones, and a notebook of an older nbformat brought to 4.5, as nbformat's own converters do: 4.0 to 4.4 by giving every
   cell an id, 3 by turning its worksheets, heading cells and outputs into those of 4 first. Ids and the version are
   set by splices; a notebook of 3 is written anew, as nbformat writes one. Nothing here reads a disk. */
import { newShortGuidBeside } from '../../../../../core/platform/ids';
import { fieldOf, parseJson, plainOf, type JObject } from './json';
import { editable } from './edit';
import { readNotebook } from './model';
import { applied, dumped, layoutOf, linesOf, memberSet, replaced, type Splice } from './write';

const VALID_ID = /^[a-zA-Z0-9-_]{1,64}$/;

/** Gives every cell without a valid id one, and every id that recurs after its first cell a new one. */
export function givenIds(text: string, renew = true): string {
  const notebook = editable(text);
  const layout = layoutOf(text);
  const taken = new Set(notebook.cells.map(cell => cell.id).filter((id): id is string => !!id && VALID_ID.test(id)));
  const seen = new Set<string>();
  const splices: Splice[] = [];
  for (const cell of notebook.cells) {
    if (cell.node.kind !== 'object') {
      continue;
    }
    const id = cell.id;
    const fine = id !== undefined && VALID_ID.test(id) && !seen.has(id);
    if (fine) {
      seen.add(id);
      continue;
    }
    if (id !== undefined && VALID_ID.test(id) && !renew) {
      continue;
    }
    const next = newShortGuidBeside(taken);
    taken.add(next);
    seen.add(next);
    const there = fieldOf(cell.node, 'id');
    splices.push(there ? replaced(text, there, next, layout) : memberSet(text, cell.node, 'id', next, layout));
  }
  return applied(text, splices);
}

/** A notebook brought to nbformat 4.5. */
export function upgraded(text: string): string {
  const parsed = parseJson(text);
  if (parsed.fault || parsed.root?.kind !== 'object') {
    throw new Error('Only a notebook that is JSON can be upgraded.');
  }
  const major = fieldOf(parsed.root, 'nbformat');
  if (major?.kind !== 'number') {
    throw new Error('The notebook does not say its version.');
  }
  if (major.value < 4) {
    return upgraded(fromThree(plainOf(parsed.root) as Record<string, unknown>, layoutOf(text)));
  }
  if (major.value > 4) {
    throw new Error(`nbformat ${major.value} is newer than 4.5.`);
  }
  const layout = layoutOf(text);
  const minor = fieldOf(parsed.root, 'nbformat_minor');
  const set = minor
    ? replaced(text, minor, 5, layout)
    : memberSet(text, parsed.root as JObject, 'nbformat_minor', 5, layout);
  const versioned = minor?.kind === 'number' && minor.value >= 5 ? text : applied(text, [set]);
  return readNotebook(versioned).cells.every(cell => cell.id && VALID_ID.test(cell.id))
    ? versioned
    : givenIds(versioned);
}

/* the names of the kinds of version 3's outputs, and of their data */
const MIME_OF: Readonly<Record<string, string>> = {
  text: 'text/plain',
  html: 'text/html',
  svg: 'image/svg+xml',
  png: 'image/png',
  jpeg: 'image/jpeg',
  latex: 'text/latex',
  javascript: 'application/javascript',
  json: 'application/json',
  markdown: 'text/markdown',
  pdf: 'application/pdf',
};
const joined = (value: unknown): string =>
  Array.isArray(value) ? value.join('') : typeof value === 'string' ? value : '';

/* a notebook of version 3 as one of 4.0, as nbformat.v4.convert.upgrade makes it */
function fromThree(old: Record<string, unknown>, layout: ReturnType<typeof layoutOf>): string {
  const worksheets = Array.isArray(old.worksheets) ? (old.worksheets as Array<Record<string, unknown>>) : [];
  const cells: unknown[] = [];
  for (const sheet of worksheets) {
    for (const cell of (Array.isArray(sheet.cells) ? sheet.cells : []) as Array<Record<string, unknown>>) {
      const metadata = (cell.metadata as Record<string, unknown> | undefined) ?? {};
      switch (cell.cell_type) {
        case 'heading':
          cells.push({
            cell_type: 'markdown',
            metadata,
            source: linesOf(`${'#'.repeat(Number(cell.level) || 1)} ${joined(cell.source).replace(/\n/g, ' ')}`),
          });
          break;
        case 'code':
          cells.push({
            cell_type: 'code',
            execution_count: typeof cell.prompt_number === 'number' ? cell.prompt_number : null,
            metadata: { ...metadata, ...(cell.collapsed !== undefined ? { collapsed: cell.collapsed } : {}) },
            outputs: ((Array.isArray(cell.outputs) ? cell.outputs : []) as Array<Record<string, unknown>>).map(
              outputFromThree,
            ),
            source: linesOf(joined(cell.input)),
          });
          break;
        default:
          cells.push({
            cell_type: cell.cell_type === 'raw' ? 'raw' : 'markdown',
            metadata,
            source: linesOf(joined(cell.source)),
          });
      }
    }
  }
  const metadata = { ...((old.metadata as Record<string, unknown> | undefined) ?? {}) };
  delete metadata.name;
  delete metadata.signature;
  return `${dumped({ cells, metadata, nbformat: 4, nbformat_minor: 0 }, layout)}${layout.eol}`;
}

function outputFromThree(output: Record<string, unknown>): unknown {
  const type = output.output_type;
  if (type === 'stream') {
    return { name: output.stream ?? 'stdout', output_type: 'stream', text: linesOf(joined(output.text)) };
  }
  if (type === 'pyerr') {
    return {
      ename: output.ename ?? '',
      evalue: output.evalue ?? '',
      output_type: 'error',
      traceback: output.traceback ?? [],
    };
  }
  const data: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(output)) {
    if (MIME_OF[key]) {
      data[MIME_OF[key]] = key === 'json' ? value : linesOf(joined(value));
    }
  }
  return type === 'pyout'
    ? {
        data,
        execution_count: typeof output.prompt_number === 'number' ? output.prompt_number : null,
        metadata: output.metadata ?? {},
        output_type: 'execute_result',
      }
    : { data, metadata: output.metadata ?? {}, output_type: 'display_data' };
}

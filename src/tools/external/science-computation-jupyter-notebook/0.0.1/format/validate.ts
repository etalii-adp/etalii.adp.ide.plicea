/* What is wrong with a notebook (etalii.adp spec 123, FR-009 to FR-019, research R2): its text checked as JSON, then
   against the nbformat schema of its own version (4.0 to 4.5; a newer minor against 4.5, with a warning; 3 and older
   only offered the upgrade), then for what nbformat.validate checks beside the schema (cell ids unique). Each finding
   says the cell it is in, the JSON path, its line and column, in a sentence a person reads, with the schema's own words
   kept, and the fix where the fix is certain. Nothing here reads a disk. */
import v40 from './schemas/nbformat.v4.0.schema.json';
import v41 from './schemas/nbformat.v4.1.schema.json';
import v42 from './schemas/nbformat.v4.2.schema.json';
import v43 from './schemas/nbformat.v4.3.schema.json';
import v44 from './schemas/nbformat.v4.4.schema.json';
import v45 from './schemas/nbformat.v4.5.schema.json';
import { atPointer, placeOf, plainOf } from './json';
import { readNotebook, type Notebook } from './model';
import { SchemaChecker } from './schema-checker';
import type { Schema, SchemaError } from './schema';
import { sentenceOf } from './sentences';
import { present } from '../../../../../core/platform/present';

export type Fix = 'give-ids' | 'new-ids' | 'upgrade';

export interface Finding {
  readonly severity: 'error' | 'warning';
  readonly message: string;
  /* the cell it is in, by its place (from 0) and id */
  readonly cell?: { readonly index: number; readonly id?: string } | undefined;
  readonly path: string;
  readonly line: number;
  readonly column: number;
  /* the schema's own keyword and words, for the details */
  readonly schema?: string;
  readonly fix?: Fix | undefined;
}

export const SCHEMAS: Readonly<Record<number, Schema>> = { 0: v40, 1: v41, 2: v42, 3: v43, 4: v44, 5: v45 };
export const NEWEST_MINOR = 5;

const checkers = new Map<number, SchemaChecker>();
const checkerOf = (minor: number): SchemaChecker => {
  let found = checkers.get(minor);
  if (!found) {
    found = new SchemaChecker(present(SCHEMAS[minor], 'SCHEMAS[minor]'));
    checkers.set(minor, found);
  }
  return found;
};

/** The errors that say most: a oneOf of cells or outputs narrowed to the branch the value's own type names, as
    nbformat's better_validation_error does. */
export function narrowed(errors: readonly SchemaError[], value: unknown): SchemaError[] {
  const out: SchemaError[] = [];
  for (const error of errors) {
    if (error.keyword !== 'oneOf' || !error.branches) {
      out.push(error);
      continue;
    }
    const at = atValue(value, error.path) as Record<string, unknown> | undefined;
    const named =
      at && typeof at === 'object'
        ? typeof at.cell_type === 'string'
          ? `${at.cell_type}_cell`
          : typeof at.output_type === 'string'
            ? at.output_type
            : undefined
        : undefined;
    const index = named ? (error.refs ?? []).findIndex(ref => ref?.endsWith(`/${named}`)) : -1;
    const branch = index >= 0 ? error.branches[index] : undefined;
    /* nbformat raises the first error of that shape alone */
    if (branch?.length) {
      out.push(...narrowed(branch.slice(0, 1), value));
    } else {
      out.push(error);
    }
  }
  return out;
}

const atValue = (value: unknown, pointer: string): unknown => {
  let at = value;
  for (const step of pointer.split('/').slice(1)) {
    at = (at as Record<string, unknown> | undefined)?.[step.replace(/~1/g, '/').replace(/~0/g, '~')];
  }
  return at;
};

/** Every finding of a notebook's text. */
export function findingsOf(text: string): Finding[] {
  return findingsOfNotebook(readNotebook(text));
}

/* The findings of a notebook: where it is not JSON, and what it has that nbformat does not allow. */
export function findingsOfNotebook(notebook: Notebook): Finding[] {
  const text = notebook.text;
  if (notebook.fault) {
    const { line, column } = placeOf(text, notebook.fault.at);
    return [
      {
        severity: 'error',
        message: `The notebook cannot be read: ${notebook.fault.message}.`,
        path: '',
        line,
        column,
      },
    ];
  }
  const root = present(notebook.root, 'notebook.root');
  const findings: Finding[] = [];
  const located = (path: string): { line: number; column: number; cell?: Finding['cell'] } => {
    const { value } = atPointer(root, path);
    const { line, column } = placeOf(text, value.start);
    const index = /^\/cells\/(\d+)/.exec(path);
    const cell = index ? notebook.cells[Number(index[1])] : undefined;
    return { line, column, ...(cell ? { cell: { index: cell.index, ...(cell.id ? { id: cell.id } : {}) } } : {}) };
  };
  const major = notebook.major;
  const minor = notebook.minor;
  if (major === undefined || minor === undefined) {
    findings.push({
      severity: 'error',
      message: 'The notebook does not say its version: it needs "nbformat" and "nbformat_minor" as whole numbers.',
      path: '',
      ...located(''),
    });
    return findings;
  }
  if (major < 4) {
    findings.push({
      severity: 'warning',
      message: `The notebook is of nbformat ${major}.${minor}, which is read only to be upgraded to 4.5.`,
      path: '/nbformat',
      ...located('/nbformat'),
      fix: 'upgrade',
    });
    return findings;
  }
  if (major > 4) {
    findings.push({
      severity: 'error',
      message: `The notebook is of nbformat ${major}.${minor}, newer than the 4.5 that is known.`,
      path: '/nbformat',
      ...located('/nbformat'),
    });
    return findings;
  }
  const checked = Math.min(minor, NEWEST_MINOR);
  if (minor > NEWEST_MINOR) {
    findings.push({
      severity: 'warning',
      message: `The notebook is of nbformat 4.${minor}; it is checked against 4.${NEWEST_MINOR}, the newest that is known.`,
      path: '/nbformat_minor',
      ...located('/nbformat_minor'),
    });
  }
  const value = plainOf(root);
  const errors = narrowed(checkerOf(checked).check(value), value);
  for (const error of errors) {
    const missingId = error.keyword === 'required' && error.member === 'id' && /^\/cells\/\d+$/.test(error.path);
    findings.push({
      severity: 'error',
      message: sentenceOf(error, value),
      path: error.path,
      ...located(error.path),
      schema: `${error.keyword}: ${error.message} (${error.schemaPath})`,
      ...(missingId ? { fix: 'give-ids' as const } : {}),
    });
  }
  /* what nbformat.validate checks beside the schema: ids that recur */
  const seen = new Map<string, number>();
  for (const cell of notebook.cells) {
    if (!cell.id) {
      continue;
    }
    const first = seen.get(cell.id);
    if (first !== undefined) {
      findings.push({
        /* nbformat gives such a cell a new id and only warns, so it is a warning here too */
        severity: 'warning',
        message: `Cell ${cell.index + 1} has the id "${cell.id}", which cell ${first + 1} has too: every cell needs an id of its own.`,
        path: `/cells/${cell.index}/id`,
        ...located(`/cells/${cell.index}/id`),
        fix: 'new-ids',
      });
    } else {
      seen.set(cell.id, cell.index);
    }
  }
  return findings;
}

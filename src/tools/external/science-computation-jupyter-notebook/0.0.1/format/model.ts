/* A notebook as the editor reads it from the places of its JSON (etalii.adp spec 123, data-model.md): its version, its
   metadata, and its cells with their sources, metadata, attachments and outputs, each keeping the part of the tree it
   was read from, so that a change finds the span it splices. What is not of the shape nbformat gives is read as far as
   it goes; the checks say what is wrong with it. Nothing here reads a disk. */
import { fieldOf, parseJson, plainOf, type Fault, type JArray, type JObject, type JValue, type Parsed } from './json';

export type CellKind = 'code' | 'markdown' | 'raw';
export const CELL_TYPES: readonly CellKind[] = ['code', 'markdown', 'raw'];

/** A MIME bundle: a kind of content by its MIME type, as text (lines joined) or, for JSON kinds, as the value. */
export type Bundle = Readonly<Record<string, unknown>>;

export type Output =
  | { readonly type: 'stream'; readonly name: string; readonly text: string; readonly node: JValue }
  | {
      readonly type: 'display_data' | 'execute_result';
      readonly data: Bundle;
      readonly metadata: Readonly<Record<string, unknown>>;
      readonly count?: number | null;
      readonly node: JValue;
    }
  | {
      readonly type: 'error';
      readonly name: string;
      readonly value: string;
      readonly traceback: readonly string[];
      readonly node: JValue;
    }
  | { readonly type: 'unknown'; readonly name: string; readonly node: JValue };

export interface Cell {
  readonly index: number;
  readonly id: string | undefined;
  /* a type nbformat does not know is read as raw, and said by `unknown` */
  readonly type: CellKind;
  readonly unknown?: string;
  readonly source: string;
  readonly metadata: Readonly<Record<string, unknown>>;
  readonly tags: readonly string[];
  readonly attachments: Readonly<Record<string, Bundle>>;
  readonly count: number | null;
  readonly outputs: readonly Output[];
  readonly node: JValue;
}

export interface Notebook {
  readonly text: string;
  readonly parsed: Parsed;
  readonly root?: JObject;
  readonly fault?: Fault;
  readonly major: number | undefined;
  readonly minor: number | undefined;
  readonly metadata: Readonly<Record<string, unknown>>;
  readonly cells: readonly Cell[];
  readonly cellList?: JArray;
}

/** A text kept as one string or as a list of lines, joined. */
export function textOf(value: JValue | undefined): string {
  if (!value) {
    return '';
  }
  if (value.kind === 'string') {
    return value.value;
  }
  if (value.kind === 'array') {
    return value.items.map(item => (item.kind === 'string' ? item.value : '')).join('');
  }
  return '';
}

const record = (value: JValue | undefined): Record<string, unknown> => {
  const plain = value ? plainOf(value) : undefined;
  return plain && typeof plain === 'object' && !Array.isArray(plain) ? (plain as Record<string, unknown>) : {};
};

/** The bundle of an output's data or an attachment, each text kind joined from its lines. */
export function bundleOf(value: JValue | undefined): Bundle {
  const out: Record<string, unknown> = {};
  if (value?.kind !== 'object') {
    return out;
  }
  for (const member of value.members) {
    out[member.key] = isJsonKind(member.key) ? plainOf(member.value) : textOf(member.value);
  }
  return out;
}

/** Whether a MIME type holds JSON rather than text (application/json, application/*+json). */
export const isJsonKind = (mime: string): boolean => /^application\/(.+\+)?json$/.test(mime);

function outputOf(node: JValue): Output {
  const type = fieldOf(node, 'output_type');
  const name = type?.kind === 'string' ? type.value : '';
  switch (name) {
    case 'stream': {
      const stream = fieldOf(node, 'name');
      return {
        type: 'stream',
        name: stream?.kind === 'string' ? stream.value : 'stdout',
        text: textOf(fieldOf(node, 'text')),
        node,
      };
    }
    case 'display_data':
    case 'execute_result': {
      const count = fieldOf(node, 'execution_count');
      return {
        type: name,
        data: bundleOf(fieldOf(node, 'data')),
        metadata: record(fieldOf(node, 'metadata')),
        ...(name === 'execute_result' ? { count: count?.kind === 'number' ? count.value : null } : {}),
        node,
      };
    }
    case 'error': {
      const traceback = fieldOf(node, 'traceback');
      const ename = fieldOf(node, 'ename');
      const evalue = fieldOf(node, 'evalue');
      return {
        type: 'error',
        name: ename?.kind === 'string' ? ename.value : '',
        value: evalue?.kind === 'string' ? evalue.value : '',
        traceback:
          traceback?.kind === 'array' ? traceback.items.map(line => (line.kind === 'string' ? line.value : '')) : [],
        node,
      };
    }
    default:
      return { type: 'unknown', name, node };
  }
}

function cellOf(node: JValue, index: number): Cell {
  const typeNode = fieldOf(node, 'cell_type');
  const named = typeNode?.kind === 'string' ? typeNode.value : '';
  const known = (CELL_TYPES as readonly string[]).includes(named);
  const id = fieldOf(node, 'id');
  const metadata = record(fieldOf(node, 'metadata'));
  const tags = Array.isArray(metadata.tags)
    ? metadata.tags.filter((tag): tag is string => typeof tag === 'string')
    : [];
  const attachments: Record<string, Bundle> = {};
  const attached = fieldOf(node, 'attachments');
  if (attached?.kind === 'object') {
    for (const one of attached.members) {
      attachments[one.key] = bundleOf(one.value);
    }
  }
  const count = fieldOf(node, 'execution_count');
  const outputs = fieldOf(node, 'outputs');
  return {
    index,
    id: id?.kind === 'string' ? id.value : undefined,
    type: known ? (named as CellKind) : 'raw',
    ...(known ? {} : { unknown: named }),
    source: textOf(fieldOf(node, 'source')),
    metadata,
    tags,
    attachments,
    count: count?.kind === 'number' ? count.value : null,
    outputs: outputs?.kind === 'array' ? outputs.items.map(outputOf) : [],
    node,
  };
}

/** Outputs as a kernel's run makes them (nbformat's JSON), read as the outputs a cell keeps are, while it runs. */
export function outputsOf(outputs: readonly unknown[]): Output[] {
  const root = parseJson(JSON.stringify(outputs)).root;
  return root?.kind === 'array' ? root.items.map(outputOf) : [];
}

/** A notebook read from its text. */
export function readNotebook(text: string): Notebook {
  const parsed = parseJson(text);
  const root = parsed.root?.kind === 'object' ? parsed.root : undefined;
  const major = fieldOf(root, 'nbformat');
  const minor = fieldOf(root, 'nbformat_minor');
  const cells = fieldOf(root, 'cells');
  const fault: Fault | undefined =
    parsed.fault ??
    (parsed.root && !root ? { message: 'a notebook is a JSON object', at: parsed.root.start } : undefined);
  return {
    text,
    parsed,
    ...(root ? { root } : {}),
    ...(fault ? { fault } : {}),
    major: major?.kind === 'number' ? major.value : undefined,
    minor: minor?.kind === 'number' ? minor.value : undefined,
    metadata: record(fieldOf(root, 'metadata')),
    cells: cells?.kind === 'array' ? cells.items.map((node, index) => cellOf(node, index)) : [],
    ...(cells?.kind === 'array' ? { cellList: cells } : {}),
  };
}

/** The language a notebook's code is in: its language_info, else its kernelspec's language, else python. */
export function languageOf(notebook: Notebook): string {
  const info = notebook.metadata.language_info as { name?: unknown } | undefined;
  const spec = notebook.metadata.kernelspec as { language?: unknown } | undefined;
  const name =
    typeof info?.name === 'string' ? info.name : typeof spec?.language === 'string' ? spec.language : 'python';
  return name.toLowerCase();
}

/** The kernel a notebook names: its kernelspec's name and display name, where it has one. */
export function kernelOf(notebook: Notebook): { name: string; display: string; language: string } | undefined {
  const spec = notebook.metadata.kernelspec as { name?: unknown; display_name?: unknown } | undefined;
  if (typeof spec?.name !== 'string') {
    return undefined;
  }
  return {
    name: spec.name,
    display: typeof spec.display_name === 'string' ? spec.display_name : spec.name,
    language: languageOf(notebook),
  };
}

/** The cell a name says: its id, or its number as #3 (from 1). */
export function cellNamed(notebook: Notebook, named: string): Cell | undefined {
  const number = /^#(\d+)$/.exec(named.trim());
  if (number) {
    return notebook.cells[Number(number[1]) - 1];
  }
  return notebook.cells.find(cell => cell.id === named);
}

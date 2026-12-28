/* What the Properties say of what is chosen in a notebook, and change there (etalii.adp spec 123, FR-031): of a cell its
   type, id, tags, whether its input and outputs are hidden, its attachments and its other metadata; of a code cell also
   its run count and how many outputs it has, with Clear Outputs; of the notebook (nothing chosen) its kernel, language,
   nbformat version, title and authors, its other metadata and what is wrong in it. Every change is one step of Undo. */
import {
  choice,
  removes,
  typed,
  type DeepReadonly,
  type PropGroup,
  type PropSheet,
  type Sheets,
} from '../../../../../core/client/portal/tool/kit';
import type { NotebookBox } from '../document';
import {
  clearOutputs,
  removeCells,
  setCellMetadata,
  setHidden,
  setNotebookMetadata,
  setTags,
  setType,
} from '../format/edit';
import { CELL_TYPES, kernelOf, languageOf, type Cell, type CellKind } from '../format/model';
import { idsOf } from '../../../../../core/client/portal/tool/kit';
import { guarded, indexOfKey, readOf, saidOf } from './shared';
import { present } from '../../../../../core/platform/present';
import { ignored } from '../../../../../core/log';

type Falsy = false | null | undefined | '' | 0;

const TYPE_NAMES: Readonly<Record<CellKind, string>> = { code: 'Code', markdown: 'Markdown', raw: 'Raw' };
const KNOWN_CELL_METADATA = new Set(['tags', 'jupyter', 'collapsed', 'scrolled']);
const KNOWN_NOTEBOOK_METADATA = new Set(['kernelspec', 'language_info', 'title', 'authors']);

/* the other members of metadata, each as a row with its JSON, which can be taken away */
const otherRows = (
  metadata: Readonly<Record<string, unknown>>,
  known: ReadonlySet<string>,
): Array<[label: string, value: string]> =>
  Object.entries(metadata)
    .filter(([key]) => !known.has(key))
    .map(([key, value]) => [key, typeof value === 'string' ? value : JSON.stringify(value)]);

/* a change of the text as one step of Undo, keeping what is chosen; what refused it is said in the Problems */
const changeBy = (sheets: Sheets<NotebookBox>, how: (text: string) => string, pick?: string): void =>
  void sheets
    .change(box => {
      box.text = guarded(box.text, how(box.text));
    }, pick)
    .catch((error: unknown) => {
      sheets.host.problems.failed(sheets.item, saidOf(error));
    });

/** The sheet of what is chosen: one cell, several, or the notebook. */
export function sheetOf(
  doc: DeepReadonly<NotebookBox>,
  element: string,
  sheets: Sheets<NotebookBox>,
): PropSheet | null {
  const { notebook } = readOf(doc.text);
  const keys = idsOf(element);
  if (keys.length > 1) {
    return null;
  }
  if (!keys.length) {
    return notebookSheet(doc, sheets);
  }
  const index = indexOfKey(notebook, present(keys[0], 'keys[0]'));
  if (index === undefined) {
    return notebookSheet(doc, sheets);
  }
  return cellSheet(present(notebook.cells[index], 'notebook.cells[index]'), element, sheets);
}

function cellSheet(cell: Cell, element: string, sheets: Sheets<NotebookBox>): PropSheet {
  const { locked } = sheets;
  const at = (how: (text: string, index: number) => string): void => {
    changeBy(
      sheets,
      text => {
        const index = indexOfKey(readOf(text).notebook, element);
        if (index === undefined) {
          throw new Error('The cell is no longer there.');
        }
        return how(text, index);
      },
      element,
    );
  };
  const jupyter = (cell.metadata.jupyter ?? {}) as { source_hidden?: unknown; outputs_hidden?: unknown };
  const groups: Array<PropGroup | Falsy> = [
    [
      'Cell',
      [
        [
          'Type',
          choice(
            cell.type,
            CELL_TYPES.map(type => [type, TYPE_NAMES[type]] as const),
            value => {
              at((text, index) => setType(text, index, value as CellKind));
            },
            locked,
          ),
        ],
        ['Id', cell.id ?? 'none'],
        [
          'Tags',
          typed(
            cell.tags.join(', '),
            value => {
              at((text, index) =>
                setTags(
                  text,
                  index,
                  value
                    .split(',')
                    .map(tag => tag.trim())
                    .filter(Boolean),
                ),
              );
            },
            locked,
          ),
        ],
        [
          'Input',
          choice(
            jupyter.source_hidden === true ? 'hidden' : 'shown',
            [
              ['shown', 'Shown'],
              ['hidden', 'Hidden'],
            ],
            value => {
              at((text, index) => setHidden(text, index, 'source', value === 'hidden'));
            },
            locked,
          ),
        ],
        ...(cell.type === 'code'
          ? ([
              [
                'Outputs',
                choice(
                  jupyter.outputs_hidden === true ? 'hidden' : 'shown',
                  [
                    ['shown', 'Shown'],
                    ['hidden', 'Hidden'],
                  ],
                  value => {
                    at((text, index) => setHidden(text, index, 'outputs', value === 'hidden'));
                  },
                  locked,
                ),
              ],
            ] as PropGroup[1])
          : []),
      ],
    ],
    cell.type === 'code' && [
      'Run',
      [
        ['Run count', cell.count === null ? 'not run' : String(cell.count)],
        ['Outputs', String(cell.outputs.length)],
        ...(cell.outputs.length && !locked
          ? ([
              [
                '',
                {
                  action: 'Clear Outputs',
                  icon: 'x',
                  run: () => {
                    at((text, index) => clearOutputs(text, [index]));
                  },
                },
              ],
            ] as PropGroup[1])
          : []),
      ],
    ],
    Object.keys(cell.attachments).length > 0 && [
      'Attachments',
      Object.entries(cell.attachments).map(
        ([name, bundle]) => [name, Object.keys(bundle).join(', ')] as [string, string],
      ),
    ],
    otherRows(cell.metadata, KNOWN_CELL_METADATA).length > 0 && [
      'Metadata',
      otherRows(cell.metadata, KNOWN_CELL_METADATA).map(
        ([key, value]) =>
          [
            key,
            typed(
              value,
              next => {
                let parsed: unknown = next;
                try {
                  parsed = next.trim() ? JSON.parse(next) : undefined;
                } catch (error) {
                  /* a text that is no JSON is kept as a text */ ignored(
                    'science-computation-jupyter-notebook/properties',
                  )(error);
                }
                at((text, index) => setCellMetadata(text, index, [key], parsed));
              },
              locked,
            ),
          ] as [string, ReturnType<typeof typed>],
      ),
    ],
    removes(
      'Cell',
      () => {
        changeBy(
          sheets,
          text =>
            removeCells(text, [
              present(indexOfKey(readOf(text).notebook, element), 'indexOfKey(readOf(text).notebook, element)'),
            ]),
          '',
        );
      },
      locked,
    ),
  ];
  return {
    icon: cell.type === 'code' ? 'code' : cell.type === 'markdown' ? 'text' : 'braces',
    colour: cell.type === 'code' ? 'blue' : cell.type === 'markdown' ? 'green' : 'muted',
    title: `${TYPE_NAMES[cell.type]} cell ${cell.index + 1}`,
    subtitle: cell.unknown ? `Of the type "${cell.unknown}", which nbformat does not know` : 'Cell of the notebook',
    groups,
  };
}

function notebookSheet(doc: DeepReadonly<NotebookBox>, sheets: Sheets<NotebookBox>): PropSheet {
  const { notebook } = readOf(doc.text);
  const { locked } = sheets;
  const kernel = kernelOf(notebook);
  const title = typeof notebook.metadata.title === 'string' ? notebook.metadata.title : '';
  const authors = Array.isArray(notebook.metadata.authors)
    ? (notebook.metadata.authors as Array<{ name?: unknown } | null>)
        .map(one => (typeof one?.name === 'string' ? one.name : ''))
        .filter(Boolean)
    : [];
  const set = (path: readonly string[], value: unknown): void => {
    changeBy(sheets, text => setNotebookMetadata(text, path, value), '');
  };
  return {
    icon: 'notebook',
    colour: 'orange',
    title: title || 'Jupyter notebook',
    subtitle: `nbformat ${notebook.major ?? '?'}.${notebook.minor ?? '?'}, ${notebook.cells.length} cell${notebook.cells.length === 1 ? '' : 's'}`,
    groups: [
      [
        'Notebook',
        [
          [
            'Title',
            typed(
              title,
              value => {
                set(['title'], value.trim() || undefined);
              },
              locked,
            ),
          ],
          [
            'Authors',
            typed(
              authors.join(', '),
              value => {
                const names = value
                  .split(',')
                  .map(name => name.trim())
                  .filter(Boolean);
                set(['authors'], names.length ? names.map(name => ({ name })) : undefined);
              },
              locked,
            ),
          ],
          ['nbformat', `${notebook.major ?? '?'}.${notebook.minor ?? '?'}`],
        ],
      ],
      [
        'Kernel',
        [
          ['Kernel', kernel ? `${kernel.display} (${kernel.name})` : 'none named'],
          ['Language', languageOf(notebook)],
        ],
      ],
      otherRows(notebook.metadata, KNOWN_NOTEBOOK_METADATA).length > 0 && [
        'Metadata',
        otherRows(notebook.metadata, KNOWN_NOTEBOOK_METADATA),
      ],
    ],
  };
}

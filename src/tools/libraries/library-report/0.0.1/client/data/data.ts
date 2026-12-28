/* The data of a report as its view Table shows it: a grid of the rows of one of its data sets, chosen by its tab, in
   which each cell is typed in as in a spreadsheet, rows and columns are added and taken away, and cells are pasted or
   read from a file. Each change is one step of Undo, and the charts show it at once. */
import { useState } from 'preact/hooks';
import type { MenuEntry, Shown } from '../../../../../../core/client/portal/tool/kit';
import { readJson, readSheet, readXmlRows, csvOf, sheetOf, type Field, type Sheet } from '../../format/data';
import { EXAMPLE } from '../../format/compose';
import type { Files, ReportFormat } from '../../format/format';
import type { DataSet, Report } from '../../format/report';
import type { ValueKind } from '../../format/values';
import { chooseFile } from '../files';
import { changeBy, type ReportBox } from '../properties';
import { readOf } from '../scene';

export const TYPES: ReadonlyArray<readonly [ValueKind, string]> = [
  ['text', 'Text'],
  ['number', 'Number'],
  ['date', 'Date'],
  ['boolean', 'Yes or no'],
];
/* no more rows than this are drawn until more are asked for */
const STEP = 200;
const plain = (name: string): string =>
  name
    .trim()
    .replace(/\W+/g, '_')
    .replace(/^(?=\d)/, '_') || 'Column';
/** Cells with the names of their fields as expressions can ask for them. */
export const cleaned = (sheet: Sheet): Sheet => ({
  ...sheet,
  fields: sheet.fields.map((field, at) => {
    const own = plain(field.name);
    const before = sheet.fields.slice(0, at).filter(one => plain(one.name) === own).length;
    return { ...field, name: before ? `${own}_${before + 1}` : own };
  }),
});
/** The rows a file holds, by the ending of its name. */
export function sheetIn(name: string, text: string): Sheet {
  if (/\.json$/i.test(name)) {
    return cleaned(sheetOf(readJson(text)));
  }
  return cleaned(/\.xml$/i.test(name) ? sheetOf(readXmlRows(text)) : readSheet(text));
}
const EMPTY: Sheet = {
  fields: [
    { name: 'Name', type: 'text' },
    { name: 'Value', type: 'number' },
  ],
  rows: [['', '']],
};

/* what the table is drawn with (useData) */
export interface DrawnData {
  report: Report;
  data: DataSet | undefined;
  sheet: Sheet;
  why: string;
  fixed: boolean;
  locked: boolean;
  rows: Sheet['rows'];
  left: number;
  more: () => void;
  choose: (name: string) => void;
  set: (row: number, column: number, value: string) => void;
  paste: (row: number, column: number, text: string) => boolean;
  rename: (field: Field, name: string) => void;
  retype: (index: number, type: string) => void;
  addField: () => void;
  addRow: () => void;
  fieldMenu: (event: MouseEvent, index: number) => void;
  rowMenu: (event: MouseEvent, index: number) => void;
  addMenu: (event: MouseEvent) => void;
  load: () => void;
  copy: () => void;
  remove: () => void;
}

/** What the grid shows and what its events do, worked out before it is drawn. */
export function useData(shown: Shown<ReportBox>, format: ReportFormat, files: Files): DrawnData {
  const { host, item, doc, locked, change } = shown;
  const [chosen, choose] = useState('');
  const [most, showTo] = useState(STEP);
  const report = readOf(format, doc?.text ?? '');
  const data: DataSet | undefined = report.data.find(one => one.name === chosen) ?? report.data[0];
  const run = (operation: (text: string) => string): Promise<void> => changeBy({ host, item, change }, operation);
  let sheet: Sheet = data?.sheet ?? { fields: data?.fields ?? [], rows: [] };
  let why = '';
  if (data && !data.sheet) {
    try {
      sheet = format.rows(report, data, files);
    } catch (error) {
      why = error instanceof Error ? error.message : String(error);
    }
  }
  const fixed = locked || !data || data.kept === 'file';
  /* the rows as they are when the change is made, since what was typed before may still be on its way */
  const edit = (by: (sheet: Sheet) => Sheet): void => {
    if (fixed) {
      return;
    }
    void run(text => {
      const now = format.read(text).data.find(one => one.name === data.name);
      const was = now?.sheet ?? { fields: now?.fields ?? [], rows: [] };
      return format.write.rows(text, data.name, by(was));
    });
  };
  const cells = (rows: Sheet['rows'], width: number): string[][] =>
    rows.map(row => Array.from({ length: width }, (_, at) => row[at] ?? ''));
  const free = (like: string): string => {
    let at = 1;
    while (report.data.some(one => one.name === `${like}${at}`)) {
      at++;
    }
    return `${like}${at}`;
  };
  const add = (name: string, rows: Sheet): void => {
    void run(text => format.write.rows(text, name, rows)).then(() => {
      choose(name);
    });
  };
  const fromFile = async (into?: string): Promise<void> => {
    const file = await chooseFile('.csv,.tsv,.txt,.json,.xml');
    if (!file) {
      return;
    }
    try {
      const rows = sheetIn(file.name, await file.text());
      if (into === undefined) {
        const like = plain(file.name.replace(/\.[^.]*$/, ''));
        add(report.data.some(one => one.name === like) ? free(like) : like, rows);
      } else {
        edit(() => rows);
      }
    } catch (error) {
      host.problems.failed(
        item,
        `${file.name} cannot be read: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  };
  const addField = (): void => {
    edit(was => {
      const names = new Set(was.fields.map(one => one.name));
      let at = was.fields.length + 1;
      while (names.has(`Column${at}`)) {
        at++;
      }
      return {
        fields: [...was.fields, { name: `Column${at}`, type: 'text' }],
        rows: was.rows.map(row => [...(cells([row], was.fields.length)[0] ?? []), '']),
      };
    });
  };
  const removeField = (index: number): void => {
    edit(was => ({
      fields: was.fields.filter((_, at) => at !== index),
      rows: cells(was.rows, was.fields.length).map(row => row.filter((_, at) => at !== index)),
    }));
  };
  const insertRow = (index: number): void => {
    edit(was => ({ ...was, rows: [...was.rows.slice(0, index), was.fields.map(() => ''), ...was.rows.slice(index)] }));
  };
  const no = fixed ? 'These rows cannot be changed here.' : null;
  return {
    report,
    data,
    sheet,
    why,
    fixed,
    locked,
    rows: sheet.rows.slice(0, most),
    left: Math.max(0, sheet.rows.length - most),
    more: () => {
      showTo(most + STEP * 5);
    },
    choose: name => {
      choose(name);
      showTo(STEP);
    },
    set: (row, column, value) => {
      edit(was => ({
        ...was,
        rows: cells(was.rows, was.fields.length).map((one, r) =>
          r === row ? one.map((cell, c) => (c === column ? value : cell)) : one,
        ),
      }));
    },
    paste: (row, column, text) => {
      if (fixed || !/[\t\n]/.test(text.trimEnd())) {
        return false;
      }
      const pasted = text
        .replace(/\r?\n$/, '')
        .split(/\r?\n/)
        .map(line => line.split('\t'));
      edit(was => {
        const rows = cells(was.rows, was.fields.length);
        pasted.forEach((line, r) => {
          const into = (rows[row + r] ??= was.fields.map(() => ''));
          line.forEach((cell, c) => {
            if (column + c < was.fields.length) {
              into[column + c] = cell;
            }
          });
        });
        return { ...was, rows };
      });
      return true;
    },
    rename: (field, name) => {
      const next = plain(name);
      if (data && next !== field.name) {
        void run(text => format.write.renameField(text, data.name, field.name, next));
      }
    },
    retype: (index, type) => {
      edit(was => ({
        ...was,
        fields: was.fields.map((one, at) => (at === index ? { ...one, type: type as ValueKind } : one)),
      }));
    },
    addField,
    addRow: () => {
      insertRow(sheet.rows.length);
    },
    fieldMenu: (event, index) => {
      event.preventDefault();
      const entries: MenuEntry[] = [
        { label: 'Add Column', icon: 'plus', disabled: no, action: addField },
        {
          label: 'Delete Column',
          icon: 'trash',
          disabled: no ?? (sheet.fields.length < 2 ? 'The data keeps one column at least.' : null),
          action: () => {
            removeField(index);
          },
        },
      ];
      host.shell.menu(entries, event.clientX, event.clientY);
    },
    rowMenu: (event, index) => {
      event.preventDefault();
      host.shell.menu(
        [
          {
            label: 'Insert Row Above',
            icon: 'plus',
            disabled: no,
            action: () => {
              insertRow(index);
            },
          },
          {
            label: 'Insert Row Below',
            icon: 'plus',
            disabled: no,
            action: () => {
              insertRow(index + 1);
            },
          },
          '-',
          {
            label: 'Delete Row',
            icon: 'trash',
            disabled: no,
            action: () => {
              edit(was => ({ ...was, rows: was.rows.filter((_, at) => at !== index) }));
            },
          },
        ],
        event.clientX,
        event.clientY,
      );
    },
    addMenu: event => {
      host.shell.menu(
        [
          {
            label: 'Empty Table',
            icon: 'table',
            action: () => {
              add(free('Data'), EMPTY);
            },
          },
          {
            label: 'Starter Rows',
            icon: 'chart',
            action: () => {
              add(free('Example'), EXAMPLE);
            },
          },
          {
            label: 'From a File',
            icon: 'folder',
            action: () => {
              void fromFile();
            },
          },
        ],
        event.clientX,
        event.clientY,
      );
    },
    load: () => {
      void fromFile(data?.name);
    },
    copy: () => {
      void navigator.clipboard.writeText(csvOf(sheet));
    },
    remove: () => {
      if (data) {
        void run(text => format.write.removeData(text, data.name));
      }
    },
  };
}

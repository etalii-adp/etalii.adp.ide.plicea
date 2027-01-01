/* The designer of what is checked row by row, as a test suite, an evaluation set and a validation procedure are: a
   building block a tool shows its items in (etalii.adp spec 110, FR-024), which reaches the page through the tool
   contract alone. The tool says what a row of it holds, which the first column is called by. People write the rows,
   say who each is of and record what came of it; nothing here runs a row, and nothing says that it did. */
import { followIds, toolBy, type Tool } from '../../../../../core/client/portal/tool/kit';
import { emptyCheck, type CheckDocument } from './document';
import { addRow, removeRows, rowsOf } from './edits';
import { checkOf } from './check.tsx';
import { rowSheet } from './sheet';

/* the designer of what is checked row by row, as a tool's view; column is what a row is called */
export const check = ({ column }: { column: string }): Tool =>
  toolBy(host =>
    host.shell.editor<CheckDocument>({
      View: checkOf(column),
      sheet: rowSheet(column),
      empty: emptyCheck,
      follow: followIds<CheckDocument>(rowsOf),
      onto: 'the table',
      offers: [{ title: 'Checklist', entries: [{ id: 'row', label: column, icon: 'check', color: 'green' }] }],
      add: (doc, { picked }) => addRow(doc, `New ${column.toLowerCase()}`, '', picked),
      selection: { all: doc => rowsOf(doc).map(([element]) => element), remove: removeRows },
    }),
  );
export type { CheckDocument, CheckRow } from './document';

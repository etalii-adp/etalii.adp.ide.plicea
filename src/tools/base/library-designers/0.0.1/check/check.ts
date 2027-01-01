/* What check.tsx draws, worked out without markup: its rows and what its events do. */
import type { Shown } from '../../../../../core/client/portal/tool/kit';
import { emptyCheck, type CheckDocument, type CheckResult } from './document';
import { addRow, newRun, removeRows, rowElement, runSaid, setRow, tally } from './edits';

/* a row as it is drawn, and what its controls do */
export interface DrawnRow {
  element: string;
  what: string;
  result: CheckResult;
  owner: string;
  on: boolean;
  pick: () => void;
  set: (change: Parameters<typeof setRow>[2]) => void;
}
export interface DrawnCheck {
  rows: DrawnRow[];
  column: string;
  locked: boolean;
  tally: string;
  lastRun: string;
  said: (lastRun: string) => void;
  newRun: () => void;
  add: () => void;
  remove: (at: number) => void;
}

/* what Check shows and what its events do, worked out before it is drawn */
export function useCheck({
  doc,
  column,
  picked,
  pick,
  change,
  locked,
}: Shown<CheckDocument> & { column: string }): DrawnCheck {
  const held = doc ?? emptyCheck();
  const chosen = new Set(picked.split(' '));
  return {
    rows: held.rows.map(([what, result, owner], at) => {
      const element = rowElement(at);
      return {
        element,
        what,
        result,
        owner,
        on: chosen.has(element),
        pick: () => {
          if (!chosen.has(element)) {
            pick(element);
          }
        },
        set: to =>
          void change(now => {
            setRow(now, element, to);
          }, element),
      };
    }),
    column,
    locked,
    tally: tally(held),
    lastRun: held.lastRun,
    said: lastRun =>
      void change(now => {
        now.lastRun = lastRun.trim();
      }),
    newRun: () =>
      void change(now => {
        newRun(now, runSaid(new Date()));
      }),
    add: () => {
      let made = '';
      void change(
        now => {
          made = addRow(now, `New ${column.toLowerCase()}`);
        },
        () => made,
      );
    },
    remove: at =>
      void change(now => {
        removeRows(now, [rowElement(at)]);
      }, ''),
  };
}

/* What the Properties say of the row of a checklist that is chosen, each part of it changed there. */
import {
  choice,
  removes,
  typed,
  type DeepReadonly,
  type PropSheet,
  type Sheets,
} from '../../../../../core/client/portal/tool/kit';
import { nth } from '../../../../../core/platform/present';
import { RESULTS, type CheckDocument, type CheckResult } from './document';
import { moveRow, removeRows, rowAt, setRow } from './edits';

/** The sheet of a row, which is called what the tool calls one (Case, Scenario); nothing where there is none. */
export const rowSheet =
  (column: string) =>
  (doc: DeepReadonly<CheckDocument>, element: string, { change, locked }: Sheets<CheckDocument>): PropSheet | null => {
    const at = rowAt(doc, element);
    if (at === undefined) {
      return null;
    }
    const [what, result, owner] = nth(doc.rows, at);
    const set = (to: Parameters<typeof setRow>[2]): void =>
      void change(now => {
        setRow(now, element, to);
      }, element);
    const moves = (by: -1 | 1) => (): void => {
      let to = element;
      void change(
        now => {
          to = moveRow(now, element, by);
        },
        () => to,
      );
    };
    const removal = removes(
      column.toLowerCase(),
      () =>
        void change(now => {
          removeRows(now, [element]);
        }, ''),
      locked,
    );
    return {
      icon: 'check',
      title: what,
      subtitle: column,
      groups: [
        [
          column,
          [
            [
              'What is checked',
              typed(
                what,
                to => {
                  set({ what: to });
                },
                locked,
                true,
              ),
            ],
            [
              'Result',
              choice(
                result,
                RESULTS,
                to => {
                  set({ result: to as CheckResult });
                },
                locked,
              ),
            ],
            [
              'Owner',
              typed(
                owner,
                to => {
                  set({ owner: to });
                },
                locked,
              ),
            ],
          ],
        ],
        removal && [
          removal[0],
          [
            ['', { action: 'Move up', icon: 'up', run: moves(-1) }],
            ['', { action: 'Move down', icon: 'down', run: moves(1) }],
            ...removal[1],
          ],
        ],
      ],
    };
  };

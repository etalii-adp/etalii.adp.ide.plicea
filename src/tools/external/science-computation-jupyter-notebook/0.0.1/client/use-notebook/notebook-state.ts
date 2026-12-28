/* What the page of a notebook keeps: the cell that is typed in, its draft, and its session. */
import { type Dispatch, type StateUpdater, useEffect, useRef, useState } from 'preact/hooks';
import { type Deleted, type NotebookShown, landingIn } from '../opened';
import { type Read, cellKey, readOf } from '../shared';
import { useSession } from '../running/run-cells';
import { type Change, type Item, type ToolHost, idsOf } from '../../../../../../core/client/portal/tool/kit';
import type { NotebookBox } from '../../document';
import type { RefObject } from 'preact';
import type { Session } from '../running/running';
import type { Finding } from '../../format/validate';

/** What the other parts of the page take from here. */
export interface NotebookState {
  readonly doc: { readonly text: string } | null;
  readonly read: Read | null;
  readonly locked: boolean;
  readonly chosenKeys: string[];
  readonly change: Change<NotebookBox>;
  readonly picked: string;
  readonly host: ToolHost;
  readonly item: Item;
  readonly timer: RefObject<ReturnType<typeof setTimeout> | undefined>;
  readonly draft: { key: string; text: string } | null;
  readonly setDraft: Dispatch<StateUpdater<{ key: string; text: string } | null>>;
  readonly pick: (element: string) => void;
  readonly edit: Dispatch<StateUpdater<string | null>>;
  readonly column: RefObject<HTMLDivElement | null>;
  readonly deleted: RefObject<Deleted[]>;
  readonly session: Session;
  readonly editing: string | null;
  readonly findings: readonly Finding[];
  readonly chord: RefObject<{ at: number; keys: string }>;
  readonly landing: number | null;
  readonly land: Dispatch<StateUpdater<number | null>>;
  readonly up: (() => void) | undefined;
}

/** What the page of a notebook keeps: the cell that is typed in, its draft, and its session. */
export function useNotebookState(shown: NotebookShown): NotebookState {
  const { host, item, doc, picked, pick, locked, change, up } = shown;
  /* the cell typed in (edit mode), and what is typed in it that is not written yet */
  const [editing, edit] = useState<string | null>(null);
  const [draft, setDraft] = useState<{ key: string; text: string } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const deleted = useRef<Deleted[]>([]);
  const chord = useRef({ at: 0, keys: '' });
  const column = useRef<HTMLDivElement>(null);
  /* where what is being dragged would land, while it is dragged over the cells: a line is drawn there */
  const [landing, land] = useState<number | null>(null);
  /* an entry dragged from the Toolbox follows the pointer, and the document area is marked while it is over it; a drag
     ended with Escape leaves the area unmarked, so the next move of the pointer takes the line away */
  useEffect(() => {
    const move = (event: PointerEvent): void => {
      const own = column.current;
      if (!own?.closest('.tx-over')) {
        land(null);
        return;
      }
      const box = own.getBoundingClientRect();
      const inside =
        event.clientX >= box.left &&
        event.clientX <= box.right &&
        event.clientY >= box.top &&
        event.clientY <= box.bottom;
      land(inside ? landingIn(own, event.clientY) : null);
    };
    const done = (): void => {
      land(null);
    };
    addEventListener('pointermove', move, true);
    addEventListener('pointerup', done, true);
    addEventListener('pointercancel', done, true);
    return () => {
      removeEventListener('pointermove', move, true);
      removeEventListener('pointerup', done, true);
      removeEventListener('pointercancel', done, true);
    };
  }, []);
  const read = doc ? readOf(doc.text) : null;
  const session = useSession(shown, read?.notebook);
  /* what is wrong is listed in the Problems while the notebook shows; picking one there chooses its cell */
  const findings = read?.findings ?? [];
  useEffect(() => {
    host.problems.report(
      item,
      findings.map(finding => {
        const cell = finding.cell ? read?.notebook.cells[finding.cell.index] : undefined;
        return {
          severity: finding.severity,
          message: `${finding.message} (line ${finding.line})`,
          ...(cell
            ? {
                select: () => {
                  pick(cellKey(cell));
                },
              }
            : {}),
        };
      }),
    );
  });
  useEffect(
    () => () => {
      host.problems.report(item, []);
    },
    [item.id],
  );
  /* a cell that is chosen is scrolled into view, as a link that opens the notebook at it asks */
  const chosenKeys = idsOf(picked);
  const first = chosenKeys[0];
  useEffect(() => {
    if (!first) {
      return;
    }
    const element = column.current?.querySelector<HTMLElement>(`[data-cell="${CSS.escape(first)}"]`);
    element?.scrollIntoView({ block: 'nearest' });
  }, [first]);
  useEffect(
    () => () => {
      clearTimeout(timer.current);
    },
    [],
  );
  return {
    doc,
    read,
    locked,
    chosenKeys,
    change,
    picked,
    host,
    item,
    timer,
    draft,
    setDraft,
    pick,
    edit,
    column,
    deleted,
    session,
    editing,
    findings,
    chord,
    landing,
    land,
    up,
  };
}

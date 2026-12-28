/* What the page of a timeline keeps: what is selected, renamed, related and dragged. */
import {
  type Change,
  type DeepReadonly,
  type HeldSelect,
  type Item,
  type Live,
  type MenuEntry,
  type Presence,
  RELATION,
  type Selecting,
  type ToolHost,
  middleOf,
  selectingOf,
  showMiddle,
  useHeldSelect,
  useLive,
  useRenaming,
} from '../../../../../../core/client/portal/tool/kit';
import type { TimelineDocument } from '../../document';
import { type Dispatch, type StateUpdater, useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { GRID, type Laid, laidOut } from '../layout';
import { addElement, idOfKey, moveBy } from '../operations';
import { nth } from '../../../../../../core/platform/present';
import { type Finding, NOTHING_TO_ARRANGE, arrange, findingsOf } from '../arrange-and-check';
import { DAY } from '../times';
import type { Together } from '../opened';
import type { RefObject } from 'preact';

/** What the other parts of the page take from here. */
export interface TimelineState {
  readonly doc: DeepReadonly<TimelineDocument> | null;
  readonly laid: Laid | null;
  readonly offered: () => MenuEntry[];
  readonly arranging: () => MenuEntry;
  readonly adds: (time: number, row: number) => MenuEntry[];
  readonly findings: Finding[];
  readonly plane: RefObject<HTMLDivElement | null>;
  readonly renamingNow: { current: string | null };
  readonly rename: (element: string | null) => void;
  readonly drawnNow: RefObject<{
    doc: DeepReadonly<TimelineDocument>;
    run: (operation: (doc: TimelineDocument) => string, typing?: boolean) => void;
    placeOf: (x: number, y: number) => { time: number; row: number };
  } | null>;
  readonly run: (operation: (doc: TimelineDocument) => string, typing?: boolean) => void;
  readonly drawBand: Dispatch<StateUpdater<string | null>>;
  readonly selecting: Selecting;
  readonly renaming: string | null;
  readonly relating: boolean;
  readonly live: Live<TimelineDocument>;
  readonly shared: Presence | null;
  readonly no: 'The timeline cannot be changed.' | null;
  readonly again: Dispatch<StateUpdater<number>>;
  readonly band: string | null;
  readonly held: HeldSelect;
  readonly looked: () => void;
}

/* what it is handed */
interface TimelineStateGiven {
  readonly kept: DeepReadonly<TimelineDocument> | null;
  readonly together: Together | undefined;
  readonly item: Item;
  readonly naming: () => string | null;
  readonly name: (element: string | null) => void;
  readonly way: string | undefined;
  readonly locked: boolean;
  readonly choose: ((way: string) => void) | undefined;
  readonly picked: string;
  readonly pick: (element: string) => void;
  readonly change: Change<TimelineDocument>;
  readonly host: ToolHost;
}

/** What the page of a timeline keeps: what is selected, renamed, related and dragged. */
export function useTimelineState({
  kept,
  together,
  item,
  naming,
  name,
  way,
  locked,
  choose,
  picked,
  pick,
  change,
  host,
}: TimelineStateGiven): TimelineState {
  /* the document as it is drawn: while something is dragged or resized, with it where the pointer has it */
  const [doc, live] = useLive<TimelineDocument>(kept);
  const [, again] = useState(0);
  useEffect(
    () =>
      together?.watch(() => {
        again(times => times + 1);
      }),
    [item.id],
  );
  const shared = together?.presence() ?? null;
  /* the element whose label is typed in place */
  const { renaming, rename, renamingNow } = useRenaming({ renaming: naming, rename: name });
  const plane = useRef<HTMLDivElement>(null);
  /* the document as it is drawn now, and what changes it, for a gesture that goes on while somebody else changes it */
  const drawnNow = useRef<{
    doc: DeepReadonly<TimelineDocument>;
    run: (operation: (doc: TimelineDocument) => string, typing?: boolean) => void;
    placeOf: (x: number, y: number) => { time: number; row: number };
  } | null>(null);
  /* the connection that is being drawn, from an element to the pointer */
  const [band, drawBand] = useState<string | null>(null);
  const relating = way === RELATION && !locked;
  const held = useHeldSelect(() => ({
    way: way ?? '',
    locked,
    busy: !!renamingNow.current || band !== null,
    choose: to => choose?.(to),
  }));
  const laid = doc ? laidOut(item.id, doc) : null;
  /* what is selected, and how it moves: an element by time and rows, a connection not at all */
  const selecting = selectingOf(
    { picked, pick, change, locked },
    element =>
      element.startsWith('e.') && laid
        ? {
            by: (doc, dx, dy) => {
              doc.elements[Number(element.slice(2))] &&
                moveBy(nth(doc.elements, Number(element.slice(2))), dx / laid.per, Math.round(dy / GRID.row));
            },
          }
        : undefined,
    { held, live },
  );
  useLayoutEffect(() => {
    const field = renaming ? plane.current?.querySelector<HTMLInputElement>('.km-edit') : null;
    if (field && document.activeElement !== field) {
      field.focus();
      field.select();
    }
  });
  /* what this page selected, told to the others while the timeline is shared */
  const markedAll = doc ? selecting.ids.flatMap(key => idOfKey(doc, key) ?? []) : [];
  useEffect(() => {
    if (shared) {
      together?.report({ selection: markedAll });
    }
  }, [!!shared, markedAll.join(' ')]);
  const followed = shared?.following?.view;
  useLayoutEffect(() => {
    const surface = plane.current?.closest<HTMLElement>('.surf');
    if (followed && surface) {
      showMiddle(surface, item.id, followed);
    }
  }, [followed?.x, followed?.y]);
  const looked = (): void => {
    if (!shared) {
      return;
    }
    requestAnimationFrame(() => {
      const surface = plane.current?.closest<HTMLElement>('.surf');
      const view = surface && middleOf(surface);
      if (view) {
        together?.report({ view });
      }
    });
  };
  useEffect(looked, [!!shared]);
  /* what is wrong, listed in the Problems while the timeline shows; picking one there selects what it is about */
  const findings = doc ? findingsOf(doc) : [];
  useEffect(() => {
    host.problems.report(
      item,
      findings.map(finding => ({
        severity: finding.severity,
        message: finding.message,
        select: () => {
          pick(finding.element);
        },
      })),
    );
  });
  useEffect(
    () => () => {
      host.problems.report(item, []);
    },
    [item.id],
  );
  const no = locked ? 'The timeline cannot be changed.' : null;
  /* changes the document and selects what the change answers; typing starts in what it added */
  const run = (operation: (doc: TimelineDocument) => string, typing = false): void => {
    if (locked) {
      return;
    }
    let next = '';
    void change(
      doc => void (next = operation(doc)),
      () => next,
      typing,
    );
  };
  const offered = (): MenuEntry[] => {
    const entry = together?.offer();
    return entry ? ['-', entry] : [];
  };
  const arranging = (): MenuEntry => ({
    label: 'Arrange diagram',
    icon: 'layout',
    disabled: no ?? (doc?.elements.length ? null : NOTHING_TO_ARRANGE),
    action: () => {
      run(d => {
        arrange(d);
        return picked;
      });
    },
  });
  /* what can be added where the menu was opened */
  const adds = (time: number, row: number): MenuEntry[] => [
    {
      label: 'Add element here',
      icon: 'plus',
      disabled: no,
      action: () => {
        run(d => addElement(d, { begin: time, end: time + 14 * DAY, row }), true);
      },
    },
    {
      label: 'Add moment here',
      disabled: no,
      action: () => {
        run(d => addElement(d, { begin: time, row }), true);
      },
    },
  ];
  return {
    doc,
    laid,
    offered,
    arranging,
    adds,
    findings,
    plane,
    renamingNow,
    rename,
    drawnNow,
    run,
    drawBand,
    selecting,
    renaming,
    relating,
    live,
    shared,
    no,
    again,
    band,
    held,
    looked,
  };
}

/* What the page of a cascading dependency graph keeps: what is selected, renamed and related. */
import {
  type Change,
  type DeepReadonly,
  type HeldSelect,
  type Item,
  type MenuEntry,
  type Point,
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
import type { CascadingDocument } from '../../document';
import { type Dispatch, type StateUpdater, useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { type Finding, addElementAt, findingsOf, idOfElement, moveElement } from '../operations';
import type { Together } from '../opened';
import type { RefObject } from 'preact';

/** What the other parts of the page take from here. */
export interface CascadingState {
  readonly doc: DeepReadonly<CascadingDocument> | null;
  readonly everything: (place: Point) => MenuEntry[];
  readonly plane: RefObject<HTMLDivElement | null>;
  readonly findings: Finding[];
  readonly selecting: Selecting;
  readonly no: 'The cascading dependency graph cannot be changed.' | null;
  readonly run: (operation: (doc: CascadingDocument) => string, typing?: boolean) => void;
  readonly offered: () => MenuEntry[];
  readonly rename: (element: string | null) => void;
  readonly renamingNow: { current: string | null };
  readonly renaming: string | null;
  readonly drawnNow: RefObject<{
    doc: DeepReadonly<CascadingDocument>;
    run: (operation: (doc: CascadingDocument) => string, typing?: boolean) => void;
    placeOf: (x: number, y: number) => Point;
  } | null>;
  readonly drawBand: Dispatch<StateUpdater<string | null>>;
  readonly refuse: Dispatch<StateUpdater<string | null>>;
  readonly relating: boolean;
  readonly shared: Presence | null;
  readonly band: string | null;
  readonly refused: string | null;
  readonly held: HeldSelect;
  readonly looked: () => void;
}

/* what it is handed */
interface CascadingStateGiven {
  readonly kept: DeepReadonly<CascadingDocument> | null;
  readonly together: Together | undefined;
  readonly item: Item;
  readonly naming: () => string | null;
  readonly name: (element: string | null) => void;
  readonly way: string | undefined;
  readonly locked: boolean;
  readonly choose: ((way: string) => void) | undefined;
  readonly picked: string;
  readonly pick: (element: string) => void;
  readonly change: Change<CascadingDocument>;
  readonly host: ToolHost;
}

/** What the page of a cascading dependency graph keeps: what is selected, renamed and related. */
export function useCascadingState({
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
}: CascadingStateGiven): CascadingState {
  const [doc, live] = useLive<CascadingDocument>(kept);
  const [, again] = useState(0);
  useEffect(
    () =>
      together?.watch(() => {
        again(times => times + 1);
      }),
    [item.id],
  );
  const shared = together?.presence() ?? null;
  /* the element whose name is typed in place */
  const { renaming, rename, renamingNow } = useRenaming({ renaming: naming, rename: name });
  const plane = useRef<HTMLDivElement>(null);
  /* the document as it is drawn now, and what changes it, for a gesture that goes on while somebody else changes it */
  const drawnNow = useRef<{
    doc: DeepReadonly<CascadingDocument>;
    run: (operation: (doc: CascadingDocument) => string, typing?: boolean) => void;
    placeOf: (x: number, y: number) => Point;
  } | null>(null);
  /* the dependency that is being drawn, from an element to the pointer */
  const [band, drawBand] = useState<string | null>(null);
  const [refused, refuse] = useState<string | null>(null);
  const relating = way === RELATION && !locked;
  const held = useHeldSelect(() => ({
    way: way ?? '',
    locked,
    busy: !!renamingNow.current || band !== null,
    choose: to => choose?.(to),
  }));
  const selecting = selectingOf(
    { picked, pick, change, locked },
    element =>
      element.startsWith('e.')
        ? {
            by: (doc, dx, dy) => {
              moveElement(doc, Number(element.slice(2)), dx, dy);
            },
          }
        : undefined,
    { held, live },
  );
  useLayoutEffect(() => {
    const field = renaming ? plane.current?.querySelector<HTMLInputElement>('.cdg-edit') : null;
    if (field && document.activeElement !== field) {
      field.focus();
      field.select();
    }
  });
  const markedAll = doc ? selecting.ids.flatMap(element => idOfElement(doc, element) ?? []) : [];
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
  /* what is wrong with the graph is listed in the Problems window while it shows */
  const findings: Finding[] = doc ? findingsOf(doc) : [];
  useEffect(() => {
    host.problems.report(
      item,
      findings.map(finding => ({
        severity: 'warning',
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
  const no = locked ? 'The cascading dependency graph cannot be changed.' : null;
  const run = (operation: (doc: CascadingDocument) => string, typing = false): void => {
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
  const everything = (place: Point): MenuEntry[] => [
    {
      label: 'Add Element Here',
      icon: 'plus',
      disabled: no,
      action: () => {
        run(d => addElementAt(d, place), true);
      },
    },
    ...offered(),
  ];
  return {
    doc,
    everything,
    plane,
    findings,
    selecting,
    no,
    run,
    offered,
    rename,
    renamingNow,
    renaming,
    drawnNow,
    drawBand,
    refuse,
    relating,
    shared,
    band,
    refused,
    held,
    looked,
  };
}

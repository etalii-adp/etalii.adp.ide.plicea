/* What the page of a dependency graph keeps: what is selected, renamed and related. */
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
import type { DependencyDocument } from '../../document';
import { type Dispatch, type StateUpdater, useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { type Finding, addNodeAt, findingsOf, idOfElement, moveNode } from '../operations';
import type { Together } from '../opened';
import type { RefObject } from 'preact';

/** What the other parts of the page take from here. */
export interface GraphState {
  readonly doc: DeepReadonly<DependencyDocument> | null;
  readonly everything: (place: Point) => MenuEntry[];
  readonly plane: RefObject<HTMLDivElement | null>;
  readonly findings: Finding[];
  readonly selecting: Selecting;
  readonly no: 'The dependency graph cannot be changed.' | null;
  readonly run: (operation: (doc: DependencyDocument) => string, typing?: boolean) => void;
  readonly offered: () => MenuEntry[];
  readonly rename: (element: string | null) => void;
  readonly renamingNow: { current: string | null };
  readonly renaming: string | null;
  readonly drawnNow: RefObject<{
    doc: DeepReadonly<DependencyDocument>;
    run: (operation: (doc: DependencyDocument) => string, typing?: boolean) => void;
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
interface GraphStateGiven {
  readonly kept: DeepReadonly<DependencyDocument> | null;
  readonly together: Together | undefined;
  readonly item: Item;
  readonly naming: () => string | null;
  readonly name: (element: string | null) => void;
  readonly way: string | undefined;
  readonly locked: boolean;
  readonly choose: ((way: string) => void) | undefined;
  readonly picked: string;
  readonly pick: (element: string) => void;
  readonly change: Change<DependencyDocument>;
  readonly host: ToolHost;
}

/** What the page of a dependency graph keeps: what is selected, renamed and related. */
export function useGraphState({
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
}: GraphStateGiven): GraphState {
  /* the document as it is drawn: while something is dragged, with it where the pointer has it */
  const [doc, live] = useLive<DependencyDocument>(kept);
  /* drawn again whenever what the others are doing changed */
  const [, again] = useState(0);
  useEffect(
    () =>
      together?.watch(() => {
        again(times => times + 1);
      }),
    [item.id],
  );
  const shared = together?.presence() ?? null;
  /* the node or dependency whose label is typed in place */
  const { renaming, rename, renamingNow } = useRenaming({ renaming: naming, rename: name });
  const plane = useRef<HTMLDivElement>(null);
  /* the document as it is drawn now, and what changes it, for a gesture that goes on while somebody else changes it */
  const drawnNow = useRef<{
    doc: DeepReadonly<DependencyDocument>;
    run: (operation: (doc: DependencyDocument) => string, typing?: boolean) => void;
    placeOf: (x: number, y: number) => Point;
  } | null>(null);
  /* the dependency that is being drawn, from a node to the pointer, as the svg draws it */
  const [band, drawBand] = useState<string | null>(null);
  /* what a drag that was let go was refused for, said on the canvas until the next one */
  const [refused, refuse] = useState<string | null>(null);
  const relating = way === RELATION && !locked;
  /* Shift held chooses Select for as long as it is, where Relation is chosen */
  const held = useHeldSelect(() => ({
    way: way ?? '',
    locked,
    busy: !!renamingNow.current || band !== null,
    choose: to => choose?.(to),
  }));
  /* what is selected, and how it is moved: a node across and onto a row, and a dependency with its nodes */
  const selecting = selectingOf(
    { picked, pick, change, locked },
    element =>
      element.startsWith('n.')
        ? {
            by: (doc, dx, dy) => {
              moveNode(doc, Number(element.slice(2)), dx, dy);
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
  /* what this page marked, told to the others while the graph is shared */
  const markedAll = doc ? selecting.ids.flatMap(element => idOfElement(doc, element) ?? []) : [];
  useEffect(() => {
    if (shared) {
      together?.report({ selection: markedAll });
    }
  }, [!!shared, markedAll.join(' ')]);
  /* following another: the place it looks at comes to the middle of this page's surface */
  const followed = shared?.following?.view;
  useLayoutEffect(() => {
    const surface = plane.current?.closest<HTMLElement>('.surf');
    if (followed && surface) {
      showMiddle(surface, item.id, followed);
    }
  }, [followed?.x, followed?.y]);
  /* where this page looks, told to the others once the surface was moved or zoomed */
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
  /* what is wrong with the graph is listed in the Problems window while it shows, and picking one there selects what
     it is about */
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
  const no = locked ? 'The dependency graph cannot be changed.' : null;
  /* changes the document and marks what the change answers; typing starts in what it added */
  const run = (operation: (doc: DependencyDocument) => string, typing = false): void => {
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
  /* the entry Collaborate, where the page offers it */
  const offered = (): MenuEntry[] => {
    const entry = together?.offer();
    return entry ? ['-', entry] : [];
  };
  /* what can be done on the canvas beside the nodes, at a place of the document */
  const everything = (place: Point): MenuEntry[] => [
    {
      label: 'Add Node Here',
      icon: 'plus',
      disabled: no,
      action: () => {
        run(d => addNodeAt(d, place), true);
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

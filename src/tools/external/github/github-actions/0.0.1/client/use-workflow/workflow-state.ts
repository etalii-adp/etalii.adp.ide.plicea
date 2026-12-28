/* What the page of a workflow keeps: what is selected, renamed, related and dragged. */
import { type Dispatch, type StateUpdater, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { readWorkflow } from '../../format/read-workflow';
import { type Laid, laidOut } from '../layout';
import {
  type Change,
  type HeldSelect,
  type Item,
  type Presence,
  RELATION,
  type Selecting,
  type ToolHost,
  middleOf,
  selectingOf,
  showMiddle,
  useHeldSelect,
  useRenaming,
} from '../../../../../../../core/client/portal/tool/kit';
import type { Dragging, Together, WorkflowShown } from '../opened';
import type { Finding, Workflow } from '../../format/workflow';
import type { WorkflowBox } from '../../document';
import type { RefObject } from 'preact';

/** What the other parts of the page take from here. */
export interface WorkflowState {
  readonly locked: boolean;
  readonly doc: { readonly text: string } | null;
  readonly host: ToolHost;
  readonly item: Item;
  readonly change: Change<WorkflowBox>;
  readonly together: Together | undefined;
  readonly workflow: Workflow;
  readonly no: 'The workflow cannot be changed.' | null;
  readonly rename: (element: string | null) => void;
  readonly selecting: Selecting;
  readonly renamingNow: { current: string | null };
  readonly renaming: string | null;
  readonly choose: ((way: string) => void) | undefined;
  readonly laid: Laid;
  readonly pick: (element: string) => void;
  readonly plane: RefObject<HTMLDivElement | null>;
  readonly drawBand: Dispatch<StateUpdater<string | null>>;
  readonly refuse: Dispatch<StateUpdater<string | null>>;
  readonly drag: Dispatch<StateUpdater<Dragging | null>>;
  readonly held: HeldSelect;
  readonly relating: boolean;
  readonly dragging: Dragging | null;
  readonly shared: Presence | null;
  readonly band: string | null;
  readonly refused: string | null;
  readonly findingOf: Map<string, Finding>;
  readonly looked: () => void;
}

/** What the page of a workflow keeps: what is selected, renamed, related and dragged. */
export function useWorkflowState(props: WorkflowShown): WorkflowState {
  const { host, item, doc, picked, pick, locked, change, way, choose, together } = props;
  const text = doc?.text ?? '';
  const workflow = useMemo(() => readWorkflow(text), [text]);
  const laid = useMemo(() => laidOut(workflow, !locked), [workflow, locked]);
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
  const { renaming, rename, renamingNow } = useRenaming(props);
  const plane = useRef<HTMLDivElement>(null);
  const [band, drawBand] = useState<string | null>(null);
  const [dragging, drag] = useState<Dragging | null>(null);
  const [refused, refuse] = useState<string | null>(null);
  const relating = way === RELATION && !locked;
  const held = useHeldSelect(() => ({
    way: way ?? '',
    locked,
    busy: !!renamingNow.current || band !== null || dragging !== null,
    choose: to => choose?.(to),
  }));
  const selecting = selectingOf({ picked, pick, change, locked }, () => undefined, { held });
  useLayoutEffect(() => {
    const field = renaming ? plane.current?.querySelector<HTMLInputElement>('.gha-edit') : null;
    if (field && document.activeElement !== field) {
      field.focus();
      field.select();
    }
  });
  /* what this page marked, told to the others while the workflow is shared */
  useEffect(() => {
    if (shared) {
      together?.report({ selection: [...selecting.ids] });
    }
  }, [!!shared, picked]);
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
  /* what GitHub would refuse, in the Problems while it shows; picking one selects what it is about */
  const findings: readonly Finding[] = doc ? workflow.findings : [];
  useEffect(() => {
    host.problems.report(
      item,
      findings.map(({ severity, message, element }) => ({
        severity,
        message,
        select: () => {
          pick(element ?? '');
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
  const findingOf = new Map<string, Finding>();
  for (const finding of findings) {
    if (finding.element && findingOf.get(finding.element)?.severity !== 'error') {
      findingOf.set(finding.element, finding);
    }
  }
  const no = locked ? 'The workflow cannot be changed.' : null;
  return {
    locked,
    doc,
    host,
    item,
    change,
    together,
    workflow,
    no,
    rename,
    selecting,
    renamingNow,
    renaming,
    choose,
    laid,
    pick,
    plane,
    drawBand,
    refuse,
    drag,
    held,
    relating,
    dragging,
    shared,
    band,
    refused,
    findingOf,
    looked,
  };
}

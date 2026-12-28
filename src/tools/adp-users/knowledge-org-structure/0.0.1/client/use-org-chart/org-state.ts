/* What the page of an organization structure keeps: what is selected, renamed, related and dragged. */
import { type Dispatch, type StateUpdater, useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import {
  type DeepReadonly,
  type HeldSelect,
  type Presence,
  RELATION,
  type Selecting,
  middleOf,
  selectingOf,
  showMiddle,
  useHeldSelect,
  useRenaming,
} from '../../../../../../core/client/portal/tool/kit';
import type { OrgDocument } from '../../document';
import type { Dragging, OrgShown } from '../drawn-org-chart';
import { type Finding, findingsOf, idOfElement } from '../folds-lines-and-findings';
import type { RefObject } from 'preact';

/** What the other parts of the page take from here. */
export interface OrgState {
  readonly no: 'The organization structure cannot be changed.' | null;
  readonly selecting: Selecting;
  readonly rename: (element: string | null) => void;
  readonly renamingNow: { current: string | null };
  readonly renaming: string | null;
  readonly drawnNow: RefObject<{
    doc: DeepReadonly<OrgDocument>;
    run: (operation: (doc: OrgDocument) => string) => void;
  } | null>;
  readonly plane: RefObject<HTMLDivElement | null>;
  readonly drawBand: Dispatch<StateUpdater<string | null>>;
  readonly refuse: Dispatch<StateUpdater<string | null>>;
  readonly drag: Dispatch<StateUpdater<Dragging | null>>;
  readonly held: HeldSelect;
  readonly relating: boolean;
  readonly shared: Presence | null;
  readonly band: string | null;
  readonly dragging: Dragging | null;
  readonly refused: string | null;
  readonly findingOf: Map<string, Finding>;
  readonly looked: () => void;
}

/* what it is handed */
interface OrgStateGiven extends Pick<OrgShown, 'item' | 'locked' | 'picked' | 'pick' | 'change' | 'doc' | 'host'> {
  readonly together: OrgShown['together'];
  readonly naming: OrgShown['renaming'];
  readonly name: OrgShown['rename'];
  readonly way: OrgShown['way'];
  readonly choose: OrgShown['choose'];
}

/** What the page of an organization structure keeps: what is selected, renamed, related and dragged. */
export function useOrgState({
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
  doc,
  host,
}: OrgStateGiven): OrgState {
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
  /* the unit or line whose name is typed in place */
  const { renaming, rename, renamingNow } = useRenaming({ renaming: naming, rename: name });
  const plane = useRef<HTMLDivElement>(null);
  /* the document as it is drawn now, and what changes it, for a gesture that goes on while somebody else changes it */
  const drawnNow = useRef<{
    doc: DeepReadonly<OrgDocument>;
    run: (operation: (doc: OrgDocument) => string) => void;
  } | null>(null);
  /* the line that is being drawn, from a unit to the pointer, as the svg draws it */
  const [band, drawBand] = useState<string | null>(null);
  /* the unit that is dragged onto another */
  const [dragging, drag] = useState<Dragging | null>(null);
  /* what a drag that was let go was refused for, said on the canvas until the next one */
  const [refused, refuse] = useState<string | null>(null);
  const relating = way === RELATION && !locked;
  /* Shift held chooses Select for as long as it is, where Relation is chosen */
  const held = useHeldSelect(() => ({
    way: way ?? '',
    locked,
    busy: !!renamingNow.current || band !== null || dragging !== null,
    choose: to => choose?.(to),
  }));
  /* what is selected: a unit is not moved freely, as the chart lays itself out, and goes under another by a drag */
  const selecting = selectingOf({ picked, pick, change, locked }, () => undefined, { held });
  useLayoutEffect(() => {
    const field = renaming ? plane.current?.querySelector<HTMLInputElement>('.org-edit') : null;
    if (field && document.activeElement !== field) {
      field.focus();
      field.select();
    }
  });
  /* what this page marked, told to the others while the chart is shared */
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
  /* what is wrong with the chart is listed in the Problems window while it shows, and picking one there selects what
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
  const findingOf = new Map<string, Finding>();
  for (const finding of findings) {
    if (!findingOf.has(finding.element)) {
      findingOf.set(finding.element, finding);
    }
  }
  const no = locked ? 'The organization structure cannot be changed.' : null;
  return {
    no,
    selecting,
    rename,
    renamingNow,
    renaming,
    drawnNow,
    plane,
    drawBand,
    refuse,
    drag,
    held,
    relating,
    shared,
    band,
    dragging,
    refused,
    findingOf,
    looked,
  };
}

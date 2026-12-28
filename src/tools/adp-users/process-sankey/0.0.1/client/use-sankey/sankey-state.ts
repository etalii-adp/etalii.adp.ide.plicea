/* What the page of a Sankey diagram keeps while it is open: what is selected, renamed and dragged, and how it is drawn now. */
import { type Dispatch, type StateUpdater, useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import {
  type DeepReadonly,
  type HeldSelect,
  type MenuEntry,
  type Presence,
  RELATION,
  type Selecting,
  middleOf,
  selectingOf,
  showMiddle,
  useHeldSelect,
  useRenaming,
} from '../../../../../../core/client/portal/tool/kit';
import type { FlowColour, SankeyDocument } from '../../document';
import type { Dragging } from '../drawn-sankey';
import {
  type Finding,
  arrange,
  findingsOf,
  idOfElement,
  scaleThickness,
  whyNotThicker,
} from '../arranging/thickness-and-findings';
import { COLOURS, addNode, flowColourOf, whyNotArrange } from '../operations';
import { nth } from '../../../../../../core/platform/present';
import type { SankeyShown } from '../opened';
import type { RefObject } from 'preact';

/** What the page keeps, for the operations and the gestures on it. */
export interface SankeyState {
  readonly selecting: Selecting;
  readonly no: 'The Sankey diagram cannot be changed.' | null;
  readonly run: (operation: (doc: SankeyDocument) => string, typing?: boolean) => void;
  readonly offered: () => MenuEntry[];
  readonly coloursMenu: (now: string | undefined, set: (doc: SankeyDocument, colour: string) => void) => MenuEntry[];
  readonly rename: (element: string | null) => void;
  readonly renamingNow: { current: string | null };
  readonly renaming: string | null;
  readonly drawnNow: RefObject<{
    doc: DeepReadonly<SankeyDocument>;
    run: (operation: (doc: SankeyDocument) => string) => void;
  } | null>;
  readonly plane: RefObject<HTMLDivElement | null>;
  readonly drawBand: Dispatch<StateUpdater<string | null>>;
  readonly refuse: Dispatch<StateUpdater<string | null>>;
  readonly drag: Dispatch<StateUpdater<Dragging | null>>;
  readonly held: HeldSelect;
  readonly relating: boolean;
  readonly everything: () => MenuEntry[];
  readonly shared: Presence | null;
  readonly band: string | null;
  readonly dragging: Dragging | null;
  readonly refused: string | null;
  readonly findingOf: Map<string, Finding>;
  readonly looked: () => void;
}

/* what it is handed */
interface SankeyStateGiven extends Pick<
  SankeyShown,
  'item' | 'locked' | 'picked' | 'pick' | 'change' | 'doc' | 'host'
> {
  readonly together: SankeyShown['together'];
  readonly naming: SankeyShown['renaming'];
  readonly name: SankeyShown['rename'];
  readonly way: SankeyShown['way'];
  readonly choose: SankeyShown['choose'];
}

/** What the page of a Sankey diagram keeps while it is open: what is selected, renamed and dragged, and how it is drawn now. */
export function useSankeyState({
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
}: SankeyStateGiven): SankeyState {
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
  /* the node whose name is typed in place */
  const { renaming, rename, renamingNow } = useRenaming({ renaming: naming, rename: name });
  const plane = useRef<HTMLDivElement>(null);
  /* the document as it is drawn now, and what changes it, for a gesture that goes on while somebody else changes it */
  const drawnNow = useRef<{
    doc: DeepReadonly<SankeyDocument>;
    run: (operation: (doc: SankeyDocument) => string) => void;
  } | null>(null);
  /* the flow that is being drawn, from a node to the pointer */
  const [band, drawBand] = useState<string | null>(null);
  /* the node that is dragged up or down its column */
  const [dragging, drag] = useState<Dragging | null>(null);
  /* what a gesture that was let go was refused for, said on the canvas until the next one */
  const [refused, refuse] = useState<string | null>(null);
  const relating = way === RELATION && !locked;
  /* Shift held chooses Select for as long as it is, where Relation is chosen */
  const held = useHeldSelect(() => ({
    way: way ?? '',
    locked,
    busy: !!renamingNow.current || band !== null || dragging !== null,
    choose: to => choose?.(to),
  }));
  /* what is selected: a node is not moved freely, as the diagram lays itself out, and changes its place by a drag */
  const selecting = selectingOf({ picked, pick, change, locked }, () => undefined, { held });
  useLayoutEffect(() => {
    const field = renaming ? plane.current?.querySelector<HTMLInputElement>('.sk-edit') : null;
    if (field && document.activeElement !== field) {
      field.focus();
      field.select();
    }
  });
  /* what this page marked, told to the others while the diagram is shared */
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
  /* what is wrong with the diagram is listed in the Problems window while it shows, and picking one there selects what
     it is about */
  const findings: Finding[] = doc ? findingsOf(doc) : [];
  useEffect(() => {
    host.problems.report(
      item,
      findings.map(finding => ({
        severity: finding.severity,
        message: finding.message,
        select: finding.element
          ? () => {
              pick(finding.element);
            }
          : undefined,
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
  const no = locked ? 'The Sankey diagram cannot be changed.' : null;
  /* changes the document and marks what the change answers; typing starts in what it added */
  const run = (operation: (doc: SankeyDocument) => string, typing = false): void => {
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
  /* the colours a node or a flow can be, for a submenu */
  const coloursMenu = (now: string | undefined, set: (doc: SankeyDocument, colour: string) => void): MenuEntry[] => [
    {
      label: 'Default',
      checked: !now,
      action: () => {
        run(d => {
          set(d, '');
          return picked;
        });
      },
    },
    '-',
    ...COLOURS.map(word => ({
      label: nth(word, 0).toUpperCase() + word.slice(1),
      checked: now === word,
      action: () => {
        run(d => {
          set(d, word);
          return picked;
        });
      },
    })),
  ];
  /* what can be done on the diagram beside its nodes and flows */
  const everything = (): MenuEntry[] => [
    {
      label: 'Add Node',
      icon: 'plus',
      disabled: no,
      action: () => {
        run(d => addNode(d), true);
      },
    },
    '-',
    {
      label: 'Arrange Diagram',
      icon: 'wand',
      disabled: no ?? (doc ? whyNotArrange(doc) : null),
      action: () => {
        run(d => arrange(d));
      },
    },
    {
      label: 'Thicker',
      icon: 'plus',
      disabled: no ?? (doc ? whyNotThicker(doc, 1) : null),
      action: () => {
        run(d => {
          scaleThickness(d, 1);
          return picked;
        });
      },
    },
    {
      label: 'Thinner',
      icon: 'minus',
      disabled: no ?? (doc ? whyNotThicker(doc, -1) : null),
      action: () => {
        run(d => {
          scaleThickness(d, -1);
          return picked;
        });
      },
    },
    {
      label: 'Flows Take the Colour Of',
      disabled: no,
      submenu: (
        [
          ['target', 'The Node They Reach'],
          ['source', 'The Node They Leave'],
        ] as Array<[FlowColour, string]>
      ).map(([one, label]) => ({
        label,
        checked: doc ? flowColourOf(doc) === one : false,
        action: () => {
          run(d => {
            if (one === 'source') {
              d['flow-color'] = 'source';
            } else {
              delete d['flow-color'];
            }
            return picked;
          });
        },
      })),
    },
    ...offered(),
  ];
  return {
    selecting,
    no,
    run,
    offered,
    coloursMenu,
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
    everything,
    shared,
    band,
    dragging,
    refused,
    findingOf,
    looked,
  };
}

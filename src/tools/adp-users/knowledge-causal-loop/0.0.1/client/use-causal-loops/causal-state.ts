/* What the page of a causal loop diagram keeps: what is selected, renamed, related and pulled. */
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
import type { CausalLoopDocument } from '../../document';
import { type Dispatch, type StateUpdater, useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { CANVAS } from '../opened';
import { addLoop, addVariable, idOfElement, moveElement } from '../operations';
import { useLinkedKeys } from '../../../../../ide/ide-links/0.0.1/client/public';
import type { Together } from '../canvas-of';
import type { RefObject } from 'preact';

/** What the other parts of the page take from here. */
export interface CausalState {
  readonly doc: DeepReadonly<CausalLoopDocument> | null;
  readonly everything: (place: Point) => MenuEntry[];
  readonly linked: ReadonlySet<string>;
  readonly plane: RefObject<HTMLDivElement | null>;
  readonly no: 'The causal loop diagram cannot be changed.' | null;
  readonly run: (operation: (doc: CausalLoopDocument) => string, typing?: boolean) => void;
  readonly pulling: number | null;
  readonly selecting: Selecting;
  readonly offered: () => MenuEntry[];
  readonly rename: (element: string | null) => void;
  readonly renamingNow: { current: string | null };
  readonly renaming: string | null;
  readonly drawnNow: RefObject<{ doc: DeepReadonly<CausalLoopDocument>; change: Change<CausalLoopDocument> } | null>;
  readonly drawBand: Dispatch<StateUpdater<string | null>>;
  readonly relating: boolean;
  readonly shared: Presence | null;
  readonly band: string | null;
  readonly pull: Dispatch<StateUpdater<number | null>>;
  readonly held: HeldSelect;
  readonly looked: () => void;
}

/* what it is handed */
interface CausalStateGiven {
  readonly kept: DeepReadonly<CausalLoopDocument> | null;
  readonly together: Together | undefined;
  readonly item: Item;
  readonly naming: () => string | null;
  readonly name: (element: string | null) => void;
  readonly change: Change<CausalLoopDocument>;
  readonly way: string | undefined;
  readonly locked: boolean;
  readonly choose: ((way: string) => void) | undefined;
  readonly picked: string;
  readonly pick: (element: string) => void;
  readonly host: ToolHost;
}

/** What the page of a causal loop diagram keeps: what is selected, renamed, related and pulled. */
export function useCausalState({
  kept,
  together,
  item,
  naming,
  name,
  change,
  way,
  locked,
  choose,
  picked,
  pick,
  host,
}: CausalStateGiven): CausalState {
  /* the document as it is drawn: while something is dragged, with it where the pointer has it */
  const [doc, live] = useLive<CausalLoopDocument>(kept);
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
  /* the variable or loop whose name is typed in place */
  const { renaming, rename, renamingNow } = useRenaming({ renaming: naming, rename: name });
  const plane = useRef<HTMLDivElement>(null);
  /* the document as it is drawn now, and what changes it, for a gesture that goes on while somebody else changes it */
  const drawnNow = useRef<{ doc: DeepReadonly<CausalLoopDocument>; change: typeof change } | null>(null);
  /* the arrow that is being drawn, from a variable to the pointer, as the svg draws it */
  const [band, drawBand] = useState<string | null>(null);
  const relating = way === RELATION && !locked;
  /* the loop whose mark is held down, which shows the arrows it runs through while it is */
  const [pulling, pull] = useState<number | null>(null);
  useEffect(() => {
    if (pulling === null) {
      return;
    }
    const letGo = (): void => {
      pull(null);
    };
    window.addEventListener('pointerup', letGo);
    window.addEventListener('pointercancel', letGo);
    return () => {
      window.removeEventListener('pointerup', letGo);
      window.removeEventListener('pointercancel', letGo);
    };
  }, [pulling]);
  /* Shift held chooses Select for as long as it is, where Relation is chosen */
  const held = useHeldSelect(() => ({
    way: way ?? '',
    locked,
    busy: !!renamingNow.current || band !== null,
    choose: to => choose?.(to),
  }));
  /* what is selected, and how it is selected and moved: a variable and a loop move, an arrow follows them, and the
     diagram itself (CANVAS) moves nothing */
  const selecting = selectingOf(
    { picked, pick, change, locked },
    element =>
      element === CANVAS || element.startsWith('l.')
        ? undefined
        : {
            by: (doc, dx, dy) => {
              moveElement(doc, element, dx, dy);
            },
          },
    { nudge: true, held, live },
  );
  useLayoutEffect(() => {
    const field = renaming ? plane.current?.querySelector<HTMLInputElement>('.km-edit') : null;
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
  const no = locked ? 'The causal loop diagram cannot be changed.' : null;
  /* changes the document and marks what the change answers; typing starts in what it added */
  const run = (operation: (doc: CausalLoopDocument) => string, typing = false): void => {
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
  /* the variables and loops that are linked with items of other documents, whose names the link icon follows
     (ide-links) */
  const linked = useLinkedKeys(host, item);
  /* the entry Collaborate, where the page offers it */
  const offered = (): MenuEntry[] => {
    const entry = together?.offer();
    return entry ? ['-', entry] : [];
  };
  /* what can be added, at a place of the document */
  const adds = (place: Point): MenuEntry[] => [
    {
      label: 'Add Variable',
      icon: 'plus',
      disabled: no,
      action: () => {
        run(d => addVariable(d, place), true);
      },
    },
    {
      label: 'Add Reinforcing Loop',
      disabled: no,
      action: () => {
        run(d => addLoop(d, 'R', place), true);
      },
    },
    {
      label: 'Add Balancing Loop',
      disabled: no,
      action: () => {
        run(d => addLoop(d, 'B', place), true);
      },
    },
  ];
  /* what can be done to the whole diagram, for the context menu beside its variables */
  const everything = (place: Point): MenuEntry[] => [...adds(place), ...offered()];
  return {
    doc,
    everything,
    linked,
    plane,
    no,
    run,
    pulling,
    selecting,
    offered,
    rename,
    renamingNow,
    renaming,
    drawnNow,
    drawBand,
    relating,
    shared,
    band,
    pull,
    held,
    looked,
  };
}

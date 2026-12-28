/* What the page of a mind map keeps: what is renamed and dragged, its notes, and where the others look. */
import { type Dispatch, type StateUpdater, useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import {
  type Change,
  type DeepReadonly,
  type Item,
  type Presence,
  type StickyNotesOf,
  type ToolHost,
  middleOf,
  showMiddle,
  useRenaming,
} from '../../../../../../core/client/portal/tool/kit';
import type { Placed, Together } from '../laid-out';
import type { MindMapDocument } from '../../document';
import { noteMarked, useNotes } from '../notes';
import { nodeAt } from '../operations';
import { useLinkedKeys } from '../../../../../ide/ide-links/0.0.1/client/public';
import type { RefObject } from 'preact';

/** What the other parts of the page take from here. */
export interface MapState {
  readonly dragging: { path: string; to: number; of: object; onto?: string | undefined } | null;
  readonly linked: ReadonlySet<string>;
  readonly laid: RefObject<Placed[]>;
  readonly shared: Presence | null;
  readonly focusing: RefObject<boolean>;
  readonly again: Dispatch<StateUpdater<number>>;
  readonly renamingNow: { current: string | null };
  readonly rename: (element: string | null) => void;
  readonly renaming: string | null;
  readonly notes: StickyNotesOf;
  readonly drawnNow: RefObject<{ doc: DeepReadonly<MindMapDocument>; change: Change<MindMapDocument> }>;
  readonly plane: RefObject<HTMLDivElement | null>;
  readonly drag: Dispatch<StateUpdater<{ path: string; to: number; of: object; onto?: string | undefined } | null>>;
  readonly looked: () => void;
}

/* what it is handed */
interface MapStateGiven {
  readonly together: Together | undefined;
  readonly item: Item;
  readonly naming: () => string | null;
  readonly name: (element: string | null) => void;
  readonly change: Change<MindMapDocument>;
  readonly picked: string;
  readonly doc: DeepReadonly<MindMapDocument> | null;
  readonly pick: (element: string) => void;
  readonly locked: boolean;
  readonly host: ToolHost;
}

/** What the page of a mind map keeps: what is renamed and dragged, its notes, and where the others look. */
export function useMapState({
  together,
  item,
  naming,
  name,
  change,
  picked,
  doc,
  pick,
  locked,
  host,
}: MapStateGiven): MapState {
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
  /* the node that is dragged among its siblings and the place it is at, for the document it was dragged on, and the node
     it goes under where it is let go now, by its path as the dragged map is drawn */
  const [dragging, drag] = useState<{ path: string; to: number; of: object; onto?: string | undefined } | null>(null);
  /* the node whose text is typed in place */
  const { renaming, rename, renamingNow } = useRenaming({ renaming: naming, rename: name });
  /* the marked node takes the focus once it is drawn, after a key or the menu changed what is marked */
  const focusing = useRef(false);
  const plane = useRef<HTMLDivElement>(null);
  const laid = useRef<Placed[]>([]);
  /* the map as it is drawn now, and what changes it, for a drag that goes on while somebody else changes it */
  const drawnNow = useRef<{ doc: DeepReadonly<MindMapDocument>; change: typeof change }>({
    doc: { root: { text: '' } },
    change,
  });
  useLayoutEffect(() => {
    const field = renaming ? plane.current?.querySelector<HTMLInputElement | HTMLTextAreaElement>('.km-edit') : null;
    if (field && document.activeElement !== field) {
      field.focus();
      field.select();
      return;
    }
    if (!focusing.current || renaming) {
      return;
    }
    focusing.current = false;
    plane.current?.querySelector<HTMLElement>(`.kn[data-el="${picked}"]`)?.focus();
  });
  /* the notes of the map: what draws them, and the keys of the one that is selected */
  const notes = useNotes({
    doc: doc?.root ? doc : { root: { text: '' } },
    picked,
    pick,
    change,
    locked,
    plane,
    menu: (entries, x, y) => {
      host.shell.menu(entries, x, y);
    },
  });
  /* what this page marked, told to the others while the mind map is shared: a node, or a note */
  const markedNow = doc?.root ? (nodeAt(doc, picked)?.id ?? noteMarked(picked) ?? undefined) : undefined;
  useEffect(() => {
    if (shared) {
      together?.report({ selection: markedNow ? [markedNow] : [] });
    }
  }, [!!shared, markedNow]);
  /* following another: the place it looks at comes to the middle of this page's surface (FR-027) */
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
  /* the nodes that are linked with items of other documents, which show the link icon after their names (ide-links) */
  const linked = useLinkedKeys(host, item);
  return {
    dragging,
    linked,
    laid,
    shared,
    focusing,
    again,
    renamingNow,
    rename,
    renaming,
    notes,
    drawnNow,
    plane,
    drag,
    looked,
  };
}

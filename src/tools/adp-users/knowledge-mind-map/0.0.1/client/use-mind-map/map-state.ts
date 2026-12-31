/* What the page of a mind map keeps: what is renamed and dragged, its notes, and where the others look. */
import { type Dispatch, type StateUpdater, useLayoutEffect, useRef, useState } from 'preact/hooks';
import {
  type Change,
  type DeepReadonly,
  type Item,
  type MenuEntry,
  type ToolHost,
  useRenaming,
  type Together,
  useNameField,
  useSelectionTold,
  useNotesHere,
  useSharing,
  type Sharing,
} from '../../../../../../core/client/portal/tool/kit';
import type { Placed } from '../laid-out';
import type { MindMapDocument } from '../../document';
import { noteMarked } from '../../../../../../core/platform/notes/notes';
import { nodeAt } from '../../format/operations';
import { useLinkedKeys } from '../../../../../ide/ide-links/0.0.1/client/public';
import type { RefObject } from 'preact';

/** What the other parts of the page take from here. */
export interface MapState extends Sharing {
  readonly dragging: { path: string; to: number; of: object; onto?: string | undefined } | null;
  readonly linked: ReadonlySet<string>;
  readonly laid: RefObject<Placed[]>;
  readonly focusing: RefObject<boolean>;
  readonly again: Dispatch<StateUpdater<number>>;
  readonly renamingNow: { current: string | null };
  readonly rename: (element: string | null) => void;
  readonly renaming: string | null;
  /* the entry of the menu of the map that adds a note */
  readonly noteEntries: () => MenuEntry[];
  readonly drawnNow: RefObject<{ doc: DeepReadonly<MindMapDocument>; change: Change<MindMapDocument> }>;
  readonly plane: RefObject<HTMLDivElement | null>;
  readonly drag: Dispatch<StateUpdater<{ path: string; to: number; of: object; onto?: string | undefined } | null>>;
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
  readonly host: ToolHost;
}

/** What the page of a mind map keeps: what is renamed and dragged, its notes, and where the others look. */
export function useMapState({ together, item, naming, name, change, picked, doc, host }: MapStateGiven): MapState {
  const [, again] = useState(0);
  /* the node that is dragged among its siblings and the place it is at, for the document it was dragged on, and the node
     it goes under where it is let go now, by its path as the dragged map is drawn */
  const [dragging, drag] = useState<{ path: string; to: number; of: object; onto?: string | undefined } | null>(null);
  /* the node whose text is typed in place */
  const { renaming, rename, renamingNow } = useRenaming({ renaming: naming, rename: name });
  /* the marked node takes the focus once it is drawn, after a key or the menu changed what is marked */
  const focusing = useRef(false);
  const plane = useRef<HTMLDivElement>(null);
  const sharing = useSharing(together, item, plane);
  const laid = useRef<Placed[]>([]);
  /* the map as it is drawn now, and what changes it, for a drag that goes on while somebody else changes it */
  const drawnNow = useRef<{ doc: DeepReadonly<MindMapDocument>; change: typeof change }>({
    doc: { root: { text: '' } },
    change,
  });
  useNameField(plane, renaming, '.km-edit');
  useLayoutEffect(() => {
    if (!focusing.current || renaming) {
      return;
    }
    focusing.current = false;
    plane.current?.querySelector<HTMLElement>(`.kn[data-el="${picked}"]`)?.focus();
  });
  const notes = useNotesHere();
  const noteEntries = (): MenuEntry[] => notes?.entries() ?? [];
  /* what this page marked, told to the others while the mind map is shared: a node, or notes */
  const markedNow = doc?.root ? nodeAt(doc, picked)?.id : undefined;
  useSelectionTold(together, sharing.shared, [
    ...(markedNow ? [markedNow] : []),
    ...(notes?.picked.flatMap(one => noteMarked(one) ?? []) ?? []),
  ]);
  /* the nodes that are linked with items of other documents, which show the link icon after their names (ide-links) */
  const linked = useLinkedKeys(host, item);
  return {
    ...sharing,
    dragging,
    linked,
    laid,
    focusing,
    again,
    renamingNow,
    rename,
    renaming,
    noteEntries,
    drawnNow,
    plane,
    drag,
  };
}

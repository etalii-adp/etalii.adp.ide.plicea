/* What the canvas of an agent behavior model does: choosing, dragging, folding and editing its nodes. */
import type { AbmShown, DrawnAbm, NotesField } from './drawn-abm';
import { useAbmState } from './use-abm/abm-state';
import { makeAbmOperations } from './use-abm/abm-operations';
import { useAbmGestures } from './use-abm/abm-gestures';

/* What the behavior tree of an agent's model shows and does: the tree read from its file, its layout, and the
   changes of each gesture. */
export function useAbm(props: AbmShown, NotesField: NotesField): DrawnAbm {
  const abmState = useAbmState(props);
  const {
    together,
    behavior,
    selecting,
    rename,
    renamingNow,
    renaming,
    dragging,
    plane,
    refuse,
    held,
    relating,
    shared,
    band,
    refused,
    findingOf,
    drawnAs,
    looked,
    pointed,
    away,
    unfollow,
    notes,
  } = abmState;
  const abmOperations = makeAbmOperations(NotesField, abmState);
  const { everything, typedIn, keys } = abmOperations;
  const { laid, origin, menu, pressNode, boxOf } = useAbmGestures(abmState, abmOperations);
  return {
    behavior,
    laid,
    origin,
    noted: !!notes?.notes.length,
    shared,
    renaming,
    rename,
    typedIn,
    renamingNow,
    plane,
    band,
    dragging,
    refused,
    clearRefused: () => {
      if (refused) {
        refuse(null);
      }
    },
    relating,
    held,
    selecting,
    findingOf,
    drawnAs: (id: string): string => drawnAs.get(id) ?? id,
    keys,
    menu,
    everything,
    pressNode,
    boxOf,
    looked,
    pointed,
    away,
    unfollow,
    follow: (id: string | null) => together?.follow(id),
  };
}

/* What an open mind map shows and does, kept while it is open. */
import type { Shown, Together } from '../../../../../core/client/portal/tool/kit';
import type { MindMapDocument } from '../document';
import type { DrawnMindMap } from './drawn-mind-map';
import { useMapState } from './use-mind-map/map-state';
import { makeMapOperations } from './use-mind-map/map-operations';
import { makeMapKeys } from './use-mind-map/map-keys';

/* what MindMap shows and what its events do, worked out before it is drawn; ${tag} says which of its returns it reached */
export function useMindMap({
  host,
  item,
  doc,
  picked,
  pick,
  named,
  open,
  up,
  locked,
  change,
  together,
  renaming: naming,
  rename: name,
}: Shown<MindMapDocument> & { together?: Together }): DrawnMindMap {
  const mapState = useMapState({ together, item, naming, name, change, picked, doc, pick, locked, host });
  const {
    dragging,
    linked,
    shared,
    focusing,
    renamingNow,
    rename,
    renaming,
    notes,
    plane,
    looked,
    pointed,
    away,
    unfollow,
  } = mapState;
  if (!doc?.root) {
    return { stop: 0 as const, up };
  }
  const mapOperations = makeMapOperations({ doc, pick, locked, change, host, item, picked }, mapState);
  const { actions, moving, onto, nodes, placedNotes, width, height, others, boxOf, run, typed, everything } =
    mapOperations;
  const { keys, press } = makeMapKeys({ picked, doc, change, locked }, mapState, mapOperations);
  return {
    stop: 1 as const,
    host,
    item,
    picked,
    pick,
    named,
    open,
    up,
    locked,
    together,
    shared,
    dragging,
    renaming,
    rename,
    renamingNow,
    focusing,
    plane,
    notes,
    looked,
    pointed,
    away,
    unfollow,
    linked,
    moving,
    onto,
    nodes,
    placedNotes,
    width,
    height,
    others,
    boxOf,
    run,
    typed,
    actions,
    everything,
    keys,
    press,
  };
}

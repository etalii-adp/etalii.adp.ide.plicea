/* What an open causal loop diagram shows and does, kept while it is open. */
import type { Shown, Together } from '../../../../../core/client/portal/tool/kit';
import type { CausalLoopDocument } from '../document';
import type { DrawnCausalLoops } from './drawn-causal-loops';
import { useCausalState } from './use-causal-loops/causal-state';
import { makeCausalLayout } from './use-causal-loops/causal-layout';
import { makeCausalOperations } from './use-causal-loops/causal-operations';
import { makeCausalGestures } from './use-causal-loops/causal-gestures';

/* what CausalLoops shows and what its events do, worked out before it is drawn; ${tag} says which of its returns it reached */
export function useCausalLoops({
  host,
  item,
  doc: kept,
  picked,
  pick,
  named,
  open,
  locked,
  change,
  up,
  way,
  choose,
  together,
  renaming: naming,
  rename: name,
}: Shown<CausalLoopDocument> & { together?: Together }): DrawnCausalLoops {
  const causalState = useCausalState({
    doc: kept,
    together,
    item,
    renaming: naming,
    rename: name,
    change,
    way,
    locked,
    choose,
    picked,
    pick,
    host,
  });
  const {
    doc,
    everything,
    plane,
    pulling,
    selecting,
    rename,
    renamingNow,
    renaming,
    relating,
    shared,
    band,
    pull,
    held,
    looked,
    pointed,
    away,
    unfollow,
    findingOf,
  } = causalState;
  if (!doc || !(doc.variables.length + doc.loops.length + (doc.notes?.length ?? 0))) {
    return { stop: 0 as const, host, up, doc, everything };
  }
  const causalLayout = makeCausalLayout({ doc }, causalState);
  const { moved, boxes, arrows, width, height, placeOf } = causalLayout;
  const { pulledArrows, actions, typed, keys } = makeCausalOperations(
    { host, item, locked, change, choose, doc },
    causalLayout,
    causalState,
  );
  const { relateFrom, pressVariable, lone, loneLink, loneDrawn, boxOf } = makeCausalGestures(
    { change, locked, pick, picked, doc },
    causalState,
    causalLayout,
  );
  return {
    stop: 1 as const,
    host,
    item,
    pick,
    named,
    open,
    locked,
    up,
    together,
    doc,
    shared,
    renaming,
    rename,
    renamingNow,
    plane,
    band,
    relating,
    pulling,
    pull,
    held,
    selecting,
    looked,
    pointed,
    away,
    unfollow,
    everything,
    boxes,
    arrows,
    moved,
    width,
    height,
    placeOf,
    findingOf,
    pulledArrows,
    actions,
    typed,
    keys,
    relateFrom,
    pressVariable,
    lone,
    loneLink,
    loneDrawn,
    boxOf,
  };
}

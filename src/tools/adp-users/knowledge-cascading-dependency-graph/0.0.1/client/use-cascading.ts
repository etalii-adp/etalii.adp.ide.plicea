/* What the canvas of a cascading dependency graph does: choosing, dragging and linking. */
import type { Shown } from '../../../../../core/client/portal/tool/kit';
import type { CascadingDocument } from '../document';
import type { Together } from './opened';
import type { DrawnCascading } from './drawn-cascading';
import { useCascadingState } from './use-cascading/cascading-state';
import { makeCascadingGestures } from './use-cascading/cascading-gestures';

/* what Cascading shows and what its events do, worked out before it is drawn; ${tag} says which of its returns it reached */
export function useCascading({
  host,
  item,
  doc: kept,
  picked,
  pick,
  locked,
  change,
  up,
  way,
  choose,
  together,
  renaming: naming,
  rename: name,
}: Shown<CascadingDocument> & { together?: Together }): DrawnCascading {
  const cascadingState = useCascadingState({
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
  });
  const {
    doc,
    everything,
    plane,
    selecting,
    run,
    rename,
    renamingNow,
    renaming,
    refuse,
    relating,
    shared,
    band,
    refused,
    held,
    looked,
  } = cascadingState;
  if (!doc?.elements.length) {
    return { stop: 0 as const, host, up, everything };
  }
  const {
    boxes,
    lines,
    width,
    height,
    stateOf,
    placeOf,
    findingOf,
    actions,
    typed,
    keys,
    connect,
    pressElement,
    boxOf,
    others,
  } = makeCascadingGestures({ host, item, locked, change, choose, picked, pick, doc }, cascadingState);
  return {
    stop: 1 as const,
    host,
    item,
    pick,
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
    refused,
    refuse,
    relating,
    held,
    selecting,
    looked,
    run,
    everything,
    boxes,
    lines,
    width,
    height,
    stateOf,
    placeOf,
    findingOf,
    actions,
    typed,
    keys,
    connect,
    pressElement,
    boxOf,
    others,
  };
}

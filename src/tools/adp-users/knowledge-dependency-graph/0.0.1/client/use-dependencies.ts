/* What an open dependency graph shows and does, kept while it is open. */
import type { Shown, Together } from '../../../../../core/client/portal/tool/kit';
import type { DependencyDocument } from '../document';
import type { DrawnDependencies } from './drawn-dependencies';
import { useGraphState } from './use-dependencies/graph-state';
import { makeGraphGestures } from './use-dependencies/graph-gestures';

/* what Dependencies shows and what its events do, worked out before it is drawn; ${tag} says which of its returns it reached */
export function useDependencies({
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
}: Shown<DependencyDocument> & { together?: Together }): DrawnDependencies {
  const graphState = useGraphState({
    doc: kept,
    together,
    item,
    renaming: naming,
    rename: name,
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
    pointed,
    away,
    unfollow,
  } = graphState;
  if (!doc?.elements.length && !doc?.notes?.length) {
    return { stop: 0 as const, host, up, everything };
  }
  const { boxes, curves, origin, width, height, placeOf, findingOf, actions, typed, keys, connect, pressNode, boxOf } =
    makeGraphGestures({ host, item, locked, change, choose, picked, pick, doc }, graphState);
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
    refused,
    refuse,
    relating,
    held,
    selecting,
    looked,
    pointed,
    away,
    unfollow,
    everything,
    boxes,
    curves,
    origin,
    width,
    height,
    placeOf,
    findingOf,
    actions,
    typed,
    keys,
    connect,
    pressNode,
    boxOf,
  };
}

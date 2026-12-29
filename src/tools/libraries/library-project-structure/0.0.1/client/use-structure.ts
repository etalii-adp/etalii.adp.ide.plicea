/* What the canvas of a structure does: choosing, dragging, linking and editing its elements. */
import type { Shown, Together } from '../../../../../core/client/portal/tool/kit';
import type { Doc } from './opened';
import type { StructureLanguage } from '../language';
import type { DrawnStructure } from './drawn-structure';
import { useStructureState } from './use-structure/structure-state';
import { useStructureOperations } from './use-structure/structure-operations';
import { makeStructureBoxes } from './use-structure/structure-boxes';

/* What Structure shows and what its events do, worked out before it is drawn. */
export function useStructure({
  language,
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
}: Shown<Doc> & { together: Together; language: StructureLanguage }): DrawnStructure {
  const structureState = useStructureState({
    kept,
    item,
    language,
    host,
    together,
    way,
    locked,
    choose,
    picked,
    pick,
    change,
  });
  const {
    selecting,
    doc,
    plane,
    startOn,
    rename,
    renamingNow,
    renaming,
    types,
    shared,
    looked,
    pointed,
    away,
    unfollow,
    held,
    relating,
    band,
    laid,
    placeOf,
    findingOf,
    connect,
  } = structureState;
  const { labelTyped, keys, everything, actions, pressEnd, notes } = useStructureOperations(
    { pick, change, locked, host, item, language, choose },
    structureState,
  );
  const { resize, open, boxOf } = makeStructureBoxes({ locked, change, host, item }, structureState);
  return {
    language,
    host,
    item,
    doc,
    types,
    locked,
    up,
    pick,
    plane,
    shared,
    together,
    looked,
    pointed,
    away,
    unfollow,
    held,
    relating,
    band,
    selecting,
    renaming,
    renamingNow,
    rename,
    labelTyped,
    keys,
    laid,
    placeOf,
    findingOf,
    everything,
    actions,
    connect,
    pressEnd,
    startOn,
    resize,
    open,
    notes,
    boxOf,
  };
}

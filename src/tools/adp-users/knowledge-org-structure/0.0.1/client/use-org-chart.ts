/* What an open organization structure shows and does, kept while it is open. */
import type { DrawnOrgChart, OrgShown } from './drawn-org-chart';
import { toggleFold } from './folds-lines-and-findings';
import { useOrgState } from './use-org-chart/org-state';
import { makeOrgOperations } from './use-org-chart/org-operations';
import { makeOrgGestures } from './use-org-chart/org-gestures';

/* What the organization chart shows and does: its tree, its layout, and the changes of each gesture. */
export function useOrgChart({
  host,
  item,
  doc,
  picked,
  pick,
  locked,
  change,
  way,
  choose,
  together,
  renaming: naming,
  rename: name,
}: OrgShown): DrawnOrgChart {
  const orgState = useOrgState({ together, item, naming, name, way, locked, choose, picked, pick, change, doc, host });
  const {
    selecting,
    rename,
    renamingNow,
    renaming,
    plane,
    refuse,
    held,
    relating,
    shared,
    band,
    dragging,
    refused,
    findingOf,
    looked,
  } = orgState;
  const orgOperations = makeOrgOperations({ locked, change, together, picked, doc, host, item }, orgState);
  const { run, everything } = orgOperations;
  const { laid, typedIn, stopTyping, keys, menu, pressUnit, boxOf, pointed, away, unfollow } = makeOrgGestures(
    { doc, locked, change, choose, pick, picked, host, together },
    orgState,
    orgOperations,
  );
  return {
    laid,
    shared,
    others: shared?.others ?? [],
    renaming,
    rename,
    typedIn,
    stopTyping,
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
    keys,
    menu,
    everything,
    pressUnit,
    boxOf,
    looked,
    pointed,
    away,
    unfollow,
    fold: (at: number) => {
      run(d => toggleFold(d, at));
    },
    follow: (id: string | null) => together?.follow(id),
  };
}

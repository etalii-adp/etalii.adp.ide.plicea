/* What an open Sankey diagram shows and does, kept while it is open. */
import type { SankeyShown } from './opened';
import type { DrawnSankey } from './drawn-sankey';
import { useSankeyState } from './use-sankey/sankey-state';
import { makeSankeyOperations } from './use-sankey/sankey-operations';
import { makeSankeyGestures } from './use-sankey/sankey-gestures';

/* What the Sankey diagram shows and does: its nodes and flows, its layout, and the changes of each gesture. */
export function useSankey({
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
}: SankeyShown): DrawnSankey {
  const sankeyState = useSankeyState({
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
    doc,
    host,
  });
  const {
    selecting,
    rename,
    renamingNow,
    renaming,
    plane,
    refuse,
    held,
    relating,
    everything,
    shared,
    band,
    dragging,
    refused,
    findingOf,
    looked,
    pointed,
    away,
    unfollow,
  } = sankeyState;
  const sankeyOperations = makeSankeyOperations({ doc, host, item, locked, change }, sankeyState);
  const { laid, typedIn, stopTyping } = sankeyOperations;
  const { keys, menu, pressNode, boxOf } = makeSankeyGestures(
    { locked, choose, doc, pick, picked, host },
    sankeyState,
    sankeyOperations,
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
    pressNode,
    boxOf,
    looked,
    pointed,
    away,
    unfollow,
    follow: (id: string | null) => together?.follow(id),
  };
}

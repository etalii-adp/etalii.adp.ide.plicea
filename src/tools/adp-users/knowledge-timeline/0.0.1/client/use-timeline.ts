/* What the canvas of a timeline does: choosing, dragging, linking and editing its elements. */
import type { Shown, Together } from '../../../../../core/client/portal/tool/kit';
import type { TimelineDocument } from '../document';
import type { VNode } from 'preact';
import type { DrawnTimeline } from './drawn-timeline';
import { useTimelineState } from './use-timeline/timeline-state';
import { makeTimelineGestures } from './use-timeline/timeline-gestures';
import { makeTimelineOperations } from './use-timeline/timeline-operations';

/* what Timeline shows and what its events do, worked out before it is drawn; ${tag} says which of its returns it reached */
export function useTimeline(
  {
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
  }: Shown<TimelineDocument> & { together?: Together },
  /* what the dialog that asks for a text shows */
  Asked: (props: { label: string; value: string }) => VNode,
): DrawnTimeline {
  const timelineState = useTimelineState({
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
    laid,
    offered,
    noteEntries,
    arranging,
    adds,
    plane,
    renamingNow,
    rename,
    run,
    selecting,
    renaming,
    relating,
    shared,
    no,
    again,
    band,
    held,
    looked,
    pointed,
    away,
    unfollow,
  } = timelineState;
  if (!doc || !laid || !(doc.elements.length + (doc.notes?.length ?? 0))) {
    return { stop: 0 as const, host, up, offered, noteEntries, arranging, adds, laid };
  }
  const timelineGestures = makeTimelineGestures({ locked, change, pick, host, kept, doc, laid }, timelineState);
  const { connections, boxes, findingOf, placeOf, typed, relateFrom, pressElement, grip, dragging, hint, lone, boxOf } =
    timelineGestures;
  const { actions, keys } = makeTimelineOperations(
    { host, item, locked, choose, doc },
    Asked,
    timelineState,
    timelineGestures,
  );
  return {
    stop: 1 as const,
    host,
    item,
    picked,
    pick,
    named,
    open,
    locked,
    up,
    choose,
    together,
    doc,
    again,
    shared,
    renaming,
    rename,
    renamingNow,
    plane,
    band,
    relating,
    held,
    laid,
    selecting,
    looked,
    pointed,
    away,
    unfollow,
    no,
    run,
    offered,
    noteEntries,
    arranging,
    adds,
    boxes,
    connections,
    findingOf,
    placeOf,
    typed,
    relateFrom,
    pressElement,
    grip,
    dragging,
    hint,
    lone,
    boxOf,
    actions,
    keys,
  };
}
